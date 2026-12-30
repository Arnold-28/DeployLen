import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model('Counter', counterSchema);

export async function nextIncidentKey() {
  const updated = await Counter.findOneAndUpdate(
    { _id: 'incidentKey' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `INC-${String(updated.seq).padStart(6, '0')}`;
}
