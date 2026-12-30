import mongoose from 'mongoose';
import { ENVIRONMENTS } from './Service.js';

export const ALERT_SEVERITIES = ['info', 'warning', 'critical'];

const alertSchema = new mongoose.Schema(
  {
    service: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Service',
      required: true,
    },
    environment: {
      type: String,
      enum: ENVIRONMENTS,
      required: true,
    },
    source: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
      default: 'manual',
    },
    externalAlertId: {
      type: String,
      default: undefined,
      trim: true,
      maxlength: 160,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    message: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    severity: {
      type: String,
      enum: ALERT_SEVERITIES,
      default: 'warning',
    },
    fingerprint: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    occurredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    occurrenceCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

alertSchema.index({ service: 1, environment: 1, fingerprint: 1 });
alertSchema.index({ occurredAt: -1 });
alertSchema.index(
  { externalAlertId: 1 },
  { unique: true, partialFilterExpression: { externalAlertId: { $type: 'string' } } }
);

export const Alert = mongoose.models.Alert || mongoose.model('Alert', alertSchema);
