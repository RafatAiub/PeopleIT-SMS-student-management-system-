import { z } from 'zod';
import { BadRequestError } from '../../utils/AppError';
import { Request, Response, NextFunction } from 'express';
import * as applicationService from './institution-application.service';
import { successResponse } from '../../utils/response';
import { resendSignupCode, startSignup, verifySignup } from './signup.service';

/** 2026-12-20: self-serve sign-up step 1 — emails a 6-digit code; nothing is created yet. */
export async function signup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    successResponse(res, await startSignup(req.body), 'We sent a 6-digit code to your email', 200);
  } catch (error) {
    next(error);
  }
}

/** Step 2 — the right code creates the school (Free plan, or the 30-day trial). */
export async function verifySignupCode(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    successResponse(res, await verifySignup(req.body), 'Your school account is ready', 201);
  } catch (error) {
    next(error);
  }
}

export async function resendSignup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await resendSignupCode(req.body);
    successResponse(res, result, result.message, 200);
  } catch (error) {
    next(error);
  }
}

export async function submitApplication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const application = await applicationService.submitApplication(req.body);
    successResponse(res, application, 'Application submitted successfully', 201);
  } catch (error) {
    next(error);
  }
}

export async function listApplications(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const list = await applicationService.listApplications(req.query.status as string | undefined);
    successResponse(res, list);
  } catch (error) {
    next(error);
  }
}

export async function getApplication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const application = await applicationService.getApplication(req.params.id);
    successResponse(res, application);
  } catch (error) {
    next(error);
  }
}

export async function approveApplication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const parsed = ApprovePlanDto.safeParse(req.body ?? {});
    if (!parsed.success) throw new BadRequestError('Choose Free plan, Paid with first month free, or Paid from today');
    const result = await applicationService.approveApplication(req.params.id, req.user!.sub, parsed.data.planChoice);
    successResponse(res, result, 'Institution application approved and Admin account created', 201);
  } catch (error) {
    next(error);
  }
}

export async function resendSetupLink(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await applicationService.resendSetupLink(req.params.id, req.user!.sub);
    successResponse(res, result, 'Set-password link re-sent');
  } catch (error) {
    next(error);
  }
}

export async function rejectApplication(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { reason } = req.body;
    const result = await applicationService.rejectApplication(req.params.id, reason, req.user!.sub);
    successResponse(res, result, 'Institution application rejected');
  } catch (error) {
    next(error);
  }
}

/** 2026-12-19: the owner picks the school's plan when approving. */
const ApprovePlanDto = z.object({ planChoice: z.enum(['FREE', 'PAID_TRIAL', 'PAID']).optional() });

