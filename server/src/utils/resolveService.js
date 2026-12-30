import mongoose from 'mongoose';
import { Service } from '../models/Service.js';
import { AppError } from './AppError.js';

export async function resolveService({ serviceId, serviceSlug }) {
  if (serviceId) {
    if (!mongoose.Types.ObjectId.isValid(serviceId)) {
      throw new AppError(400, 'Invalid service ID', [
        { field: 'service', message: 'Invalid service ID format' },
      ]);
    }
    const found = await Service.findById(serviceId);
    if (!found) {
      throw new AppError(404, 'Service not found');
    }
    return found;
  }

  if (serviceSlug) {
    const found = await Service.findOne({ slug: String(serviceSlug).trim().toLowerCase() });
    if (!found) {
      throw new AppError(404, `Service "${serviceSlug}" not found`);
    }
    return found;
  }

  throw new AppError(400, 'Either serviceId or serviceSlug is required');
}

