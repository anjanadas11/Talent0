import { Request, Response, NextFunction } from 'express';
import { UserRole } from '@talento/shared';
import { sendError } from '../utils/response';

export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, 'Unauthorized. Please sign in.', 401);
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      sendError(
        res,
        `Forbidden. Access requires one of the following roles: [${allowedRoles.join(', ')}]`,
        403
      );
      return;
    }

    next();
  };
}
