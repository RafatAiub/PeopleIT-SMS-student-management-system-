import { Request, Response, NextFunction } from 'express';
import { UserService } from './user.service';
import * as approvalService from './registration-approval.service';
import { successResponse, paginatedResponse } from '../../utils/response';
import { UserRole } from '@prisma/client';

export class UserController {
  // ── Approval queue for self-registered users ──────────────────────────────

  static async listPendingRegistrations(req: Request, res: Response, next: NextFunction) {
    try {
      const pending = await approvalService.listPending(req.tenantId!);
      return successResponse(res, pending, 'Pending registrations retrieved');
    } catch (error) {
      next(error);
    }
  }

  static async approveRegistration(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await approvalService.approve(
        req.tenantId!,
        req.params.id,
        req.body.role as UserRole | undefined,
        req.user!.sub,
      );
      return successResponse(res, result, result.message);
    } catch (error) {
      next(error);
    }
  }

  static async rejectRegistration(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await approvalService.reject(req.tenantId!, req.params.id);
      return successResponse(res, result, result.message);
    } catch (error) {
      next(error);
    }
  }
  static async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await UserService.createUser(req.tenantId!, req.body, req.user!.role as UserRole);
      return successResponse(res, user, 'User created successfully', 201);
    } catch (error) {
      next(error);
    }
  }

  static async getUser(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await UserService.getUser(req.tenantId!, req.params.id);
      return successResponse(res, user, 'User retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  static async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const pageSize = req.query.pageSize ? parseInt(req.query.pageSize as string, 10) : 10;
      const search = req.query.search as string;
      // Only the platform owner may list another institution's users; everyone
      // else is pinned to their own tenant whatever the query says.
      const requested = typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
      const targetInstitutionId = req.user?.role === UserRole.SUPER_ADMIN ? requested || req.tenantId : req.tenantId;

      const { total, users } = await UserService.listUsers(targetInstitutionId, {
        role: req.query.role as UserRole,
        search,
        page,
        pageSize,
        institutionId: targetInstitutionId,
      });
      return paginatedResponse(res, users, total, page, pageSize, 'Users retrieved successfully');
    } catch (error) {
      next(error);
    }
  }

  static async updateUser(req: Request, res: Response, next: NextFunction) {
    try {
      const user = await UserService.updateUser(req.tenantId!, req.params.id, req.body, req.user!.role as UserRole);
      return successResponse(res, user, 'User updated successfully');
    } catch (error) {
      next(error);
    }
  }

  static async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      await UserService.changePassword(req.tenantId!, req.user!.sub, req.body, req.user!.sessionId);
      return successResponse(res, null, 'Password changed successfully');
    } catch (error) {
      next(error);
    }
  }

  static async searchUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const q = req.query.q as string;
      if (!q || q.length < 2) {
        return successResponse(res, [], 'Search query must be at least 2 characters');
      }
      
      // P6 (B8): never run with an undefined tenant (SUPER_ADMIN without X-Institution-Id).
      if (!req.tenantId) {
        return successResponse(res, [], 'Select an institution first');
      }
      // P6 (B8): students and guardians may only find staff (to message a
      // teacher) and never by email — the school directory is staff-only.
      const isStaffCaller = !['STUDENT', 'GUARDIAN'].includes(req.user!.role);
      const { prisma } = require('../../config/prisma');
      const users = await prisma.user.findMany({
        where: {
          institutionId: req.tenantId,
          isActive: true,
          ...(isStaffCaller ? {} : { role: { notIn: ['STUDENT', 'GUARDIAN', 'SUPER_ADMIN'] } }),
          OR: [
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            ...(isStaffCaller ? [{ email: { contains: q, mode: 'insensitive' } }] : []),
          ],
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
          avatarUrl: true,
        },
        take: 20,
      });
      return successResponse(res, users, 'Users searched successfully');
    } catch (error) {
      next(error);
    }
  }

  static async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      const trash = await UserService.deleteUser(req.tenantId!, req.params.id, { userId: req.user?.sub, role: req.user?.role });
      return successResponse(res, { trash }, 'User moved to trash');
    } catch (error) {
      next(error);
    }
  }
}
