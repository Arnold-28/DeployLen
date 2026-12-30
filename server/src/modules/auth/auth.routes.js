import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { sendSuccess } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { listUsers, loginUser, registerUser } from './auth.service.js';
import { loginSchema, registerSchema } from './auth.validation.js';

const router = Router();

router.post(
  '/register',
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const data = await registerUser(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Account created successfully',
      data,
    });
  })
);

router.post(
  '/login',
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const data = await loginUser(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Signed in successfully',
      data,
    });
  })
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    return sendSuccess(res, {
      message: 'Current user profile',
      data: { user: req.user.toJSON() },
    });
  })
);

router.get(
  '/users',
  requireAuth,
  asyncHandler(async (_req, res) => {
    const users = await listUsers();
    return sendSuccess(res, {
      message: 'Team members fetched',
      data: { users },
    });
  })
);

export const authRouter = router;

