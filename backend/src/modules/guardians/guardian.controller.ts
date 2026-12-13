import { listToolsOf } from '../data-tools/dataTools.list';
import { Request, Response, NextFunction } from 'express';
import * as guardianService from './guardian.service';
import { successResponse, paginatedResponse } from '../../utils/response';
import { getAccess } from '../permissions/permissions.access';
import { hasRight } from '../permissions/permissions.catalog';
import { actorOf, presentRow, presentRows } from '../custom-fields/properties.service';

/** B028: role scope + NID visibility for guardian reads. */
async function viewerOf(req: Request): Promise<guardianService.GuardianViewer> {
  const role = req.user!.role;
  const access = req.access ?? (await getAccess(req.user!.sub, req.tenantId!, role));
  const canSeeNid = role === 'ADMIN' || role === 'SUPER_ADMIN' || (access.governed && hasRight(access.rights, 'guardians', 'edit'));
  return { userId: req.user!.sub, role, canSeeNid };
}

// =============================================================================
// Guardian Controller
// =============================================================================

export async function listGuardians(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { guardians, total } = await guardianService.listGuardians(req.tenantId!, req.query as never, await viewerOf(req), await listToolsOf(req, 'GUARDIAN'));
    const visible = await presentRows(req.tenantId!, 'GUARDIAN', await actorOf(req), guardians);
    paginatedResponse(res, visible, total, Number(req.query.page) || 1, Number(req.query.pageSize) || 20);
  } catch (error) { next(error); }
}

export async function getGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const guardian = await guardianService.getGuardian(req.tenantId!, req.params.id, await viewerOf(req));
    successResponse(res, await presentRow(req.tenantId!, 'GUARDIAN', await actorOf(req), guardian));
  } catch (error) { next(error); }
}

export async function createGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = await actorOf(req);
    const guardian = await guardianService.createGuardian(req.tenantId!, req.body, actor);
    successResponse(res, await presentRow(req.tenantId!, 'GUARDIAN', actor, guardian), 'Guardian created successfully', 201);
  } catch (error) { next(error); }
}

export async function updateGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const actor = await actorOf(req);
    const guardian = await guardianService.updateGuardian(req.tenantId!, req.params.id, req.body, actor);
    successResponse(res, await presentRow(req.tenantId!, 'GUARDIAN', actor, guardian), 'Guardian updated successfully');
  } catch (error) { next(error); }
}

export async function deleteGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const trash = await guardianService.deleteGuardian(req.tenantId!, req.params.id, { userId: req.user?.sub, role: req.user?.role });
    successResponse(res, { trash }, 'Guardian moved to trash');
  } catch (error) { next(error); }
}

export async function linkGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const link = await guardianService.linkGuardianToStudent(req.tenantId!, req.params.studentId, req.body);
    successResponse(res, link, 'Guardian linked to student', 201);
  } catch (error) { next(error); }
}

export async function getMyStudents(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const students = await guardianService.getMyLinkedStudentSummaries(req.tenantId!, req.user!.sub);
    successResponse(res, students);
  } catch (error) { next(error); }
}

export async function unlinkGuardian(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await guardianService.unlinkGuardianFromStudent(req.tenantId!, req.params.studentId, req.params.guardianId);
    successResponse(res, null, 'Guardian unlinked from student');
  } catch (error) { next(error); }
}
