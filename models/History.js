import mongoose from 'mongoose';

const historySchema = new mongoose.Schema(
  { type: String, name: String },
  { timestamps: true }
);

export default mongoose.models.History || mongoose.model('History', historySchema);
