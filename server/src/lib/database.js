import mongoose from 'mongoose';

export const databaseState = {
  connected: false
};

export async function connectDatabase() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.log('MONGO_URI not set. Running with in-memory demo store.');
    return;
  }

  await mongoose.connect(uri);
  databaseState.connected = true;
  console.log('MongoDB connected.');
}
