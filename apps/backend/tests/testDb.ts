process.env.MONGOMS_SKIP_MD5_CHECK = 'true';
import mongoose from 'mongoose';
// Removed static import; using dynamic require after env vars

let mongoServer: any = null;

export const connectTestDb = async () => {
  if (process.env.TEST_MONGODB_URI) {
    await mongoose.connect(process.env.TEST_MONGODB_URI);
  } else {
    // Pin version to make it deterministic. Network conditions may still block download.
// Dynamically require after env setup
    const { MongoMemoryServer } = require('mongodb-memory-server');
    mongoServer = await MongoMemoryServer.create({ binary: { skipMD5: true } });
    await mongoose.connect(mongoServer.getUri());
  }
};

export const closeTestDb = async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
};
