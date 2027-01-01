import createHttpError from 'http-errors';
import { removeTemporaryUpload } from './uploadMiddleware.js';

const validateBody = schema => {
  return async (req, res, next) => {
    const { error, value } = schema.validate(req.body);

    if (error) {
      await removeTemporaryUpload(req.file);
      next(createHttpError(400, error.details[0].message));
      return;
    }

    req.body = value;
    next();
  };
};

export { validateBody };
