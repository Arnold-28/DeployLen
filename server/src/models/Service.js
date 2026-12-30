import mongoose from 'mongoose';

export const ENVIRONMENTS = ['development', 'staging', 'production'];
export const CRITICALITIES = ['low', 'medium', 'high', 'critical'];

const serviceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    ownerTeam: {
      type: String,
      default: 'Platform Engineering',
      trim: true,
      maxlength: 100,
    },
    repositoryUrl: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    criticality: {
      type: String,
      enum: CRITICALITIES,
      default: 'medium',
    },
    environments: {
      type: [String],
      enum: ENVIRONMENTS,
      default: ['development', 'staging', 'production'],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one environment is required',
      },
    },
    isActive: {
      type: Boolean,
      default: true,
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

serviceSchema.index({ isActive: 1, criticality: 1 });
serviceSchema.index({ name: 'text', slug: 'text', description: 'text' });

export const Service = mongoose.models.Service || mongoose.model('Service', serviceSchema);
