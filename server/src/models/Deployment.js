import mongoose from 'mongoose';
import { ENVIRONMENTS } from './Service.js';

export const DEPLOYMENT_STATUSES = ['started', 'success', 'failed', 'rolled_back'];

const deploymentSchema = new mongoose.Schema(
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
    version: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    commitSha: {
      type: String,
      default: '',
      trim: true,
      maxlength: 64,
    },
    branch: {
      type: String,
      default: 'main',
      trim: true,
      maxlength: 120,
    },
    actor: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      enum: DEPLOYMENT_STATUSES,
      default: 'success',
    },
    deployedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    releaseUrl: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    source: {
      type: String,
      enum: ['manual', 'webhook'],
      default: 'manual',
    },
    externalId: {
      type: String,
      default: undefined,
      trim: true,
      maxlength: 160,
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

deploymentSchema.index({ service: 1, environment: 1, deployedAt: -1 });
deploymentSchema.index({ status: 1, deployedAt: -1 });
deploymentSchema.index(
  { externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

export const Deployment = mongoose.models.Deployment || mongoose.model('Deployment', deploymentSchema);
