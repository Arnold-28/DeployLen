import mongoose from 'mongoose';
import { ENVIRONMENTS } from './Service.js';
import { ALERT_SEVERITIES } from './Alert.js';

export const INCIDENT_STATUSES = ['open', 'acknowledged', 'investigating', 'resolved'];

export const ALLOWED_STATUS_TRANSITIONS = {
  open: ['acknowledged', 'investigating', 'resolved'],
  acknowledged: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: [],
};

const correlationSchema = new mongoose.Schema(
  {
    deployment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deployment',
      default: null,
    },
    matchedAt: {
      type: Date,
      default: null,
    },
    deltaMinutes: {
      type: Number,
      default: null,
    },
    windowMinutes: {
      type: Number,
      default: null,
    },
    reason: {
      type: String,
      default: '',
    },
    confidenceLabel: {
      type: String,
      default: 'Possible recent deployment match',
    },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    incidentKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    summary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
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
    fingerprint: {
      type: String,
      required: true,
      trim: true,
    },
    severity: {
      type: String,
      enum: ALERT_SEVERITIES,
      default: 'warning',
    },
    status: {
      type: String,
      enum: INCIDENT_STATUSES,
      default: 'open',
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    alerts: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Alert',
      },
    ],
    alertCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    correlation: {
      type: correlationSchema,
      default: null,
    },
    openedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionSummary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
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

incidentSchema.index({ status: 1, severity: 1, openedAt: -1 });
incidentSchema.index({ service: 1, environment: 1, fingerprint: 1, status: 1 });
incidentSchema.index({ openedAt: -1 });

export const Incident = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);
