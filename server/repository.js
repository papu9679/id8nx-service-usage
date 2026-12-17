import { readFile } from 'node:fs/promises';
import { MongoClient } from 'mongodb';

const fixturePath = new URL('../data/usage.json', import.meta.url);
const seedPrefix = 'operations-usage-demo-v1:';
const seedIdPattern = /^operations-usage-demo-v1:/;

async function readFixture() {
  const rows = JSON.parse(await readFile(fixturePath, 'utf8'));
  if (!Array.isArray(rows)) throw new TypeError('The usage fixture must contain an array.');
  return rows;
}

export async function openUsageRepository({ mongoUri, mongoDb, mongoCollection }) {
  if (!mongoUri) {
    const rows = await readFixture();
    return { source: 'fixture', read: async () => rows, close: async () => {} };
  }

  const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5_000 });
  const importedRows = { _id: { $not: seedIdPattern } };

  try {
    await client.connect();
    const collection = client.db(mongoDb).collection(mongoCollection);
    if (!await collection.findOne(importedRows, { projection: { _id: 1 } })) {
      const rows = await readFixture();
      const operations = rows.map((row, index) => ({
        updateOne: {
          filter: { _id: `${seedPrefix}${String(index).padStart(6, '0')}` },
          update: { $setOnInsert: row },
          upsert: true,
        },
      }));
      if (operations.length) await collection.bulkWrite(operations, { ordered: false });
    }

    return {
      source: 'mongodb',
      async read() {
        const rows = await collection.find(importedRows).sort({ _id: 1 }).toArray();
        if (rows.length) return rows;
        return collection.find({ _id: seedIdPattern }).sort({ _id: 1 }).toArray();
      },
      close: () => client.close(),
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}
