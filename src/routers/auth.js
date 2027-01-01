import { Router } from 'express';
import {
  registerUserController,
  loginUserController,
  refreshUserSessionController,
  logoutUserController,
  sendResetEmailController,
  resetPasswordController,
} from '../controllers/auth.js';
import { ctrlWrapper } from '../utils/ctrlWrapper.js';
import { validateBody } from '../middlewares/validateBody.js';
import {
  registerUserSchema,
  loginUserSchema,
  sendResetEmailSchema,
  resetPasswordSchema,
} from '../schemas/auth.js';

const router = Router();

router.post(
  '/register',
  ctrlWrapper(validateBody(registerUserSchema)),
  ctrlWrapper(registerUserController)
);

router.post(
  '/login',
  ctrlWrapper(validateBody(loginUserSchema)),
  ctrlWrapper(loginUserController)
);

router.post('/refresh', ctrlWrapper(refreshUserSessionController));

router.post('/logout', ctrlWrapper(logoutUserController));

router.post(
  '/send-reset-email',
  ctrlWrapper(validateBody(sendResetEmailSchema)),
  ctrlWrapper(sendResetEmailController)
);

router.post(
  '/reset-pwd',
  ctrlWrapper(validateBody(resetPasswordSchema)),
  ctrlWrapper(resetPasswordController)
);

export default router;
