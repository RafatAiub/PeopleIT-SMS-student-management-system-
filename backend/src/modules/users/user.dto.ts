import { z } from 'zod';
import { UserRole } from '@prisma/client';
import { banglaNameSchema, nidSchema } from '../../utils/bdFields';

export const CreateUserSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  role: z.nativeEnum(UserRole),
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  phone: z.string().optional().nullable(),
  avatarUrl: z.string().optional().nullable(),
  
  // Student specifics
  rollNumber: z.string().optional().nullable(),
  admissionDate: z.string().optional().nullable(),
  dateOfBirth: z.string().optional().nullable(),
  gender: z.string().optional().nullable(),
  bloodGroup: z.string().optional().nullable(),
  religion: z.string().optional().nullable(),
  nationality: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  classId: z.string().optional().nullable(),
  sectionId: z.string().optional().nullable(),

  // Teacher specifics
  qualification: z.string().optional().nullable(),
  subjectExpertise: z.string().optional().nullable(),
  joiningDate: z.string().optional().nullable(),
  permanentAddress: z.string().optional().nullable(),
  canManageStudents: z.boolean().optional(),
  // T17 teacher custom properties (validated by the property engine)
  customFields: z.record(z.unknown()).optional().nullable(),

  // Guardian specifics
  relationship: z.string().optional().nullable(),
  occupation: z.string().optional().nullable(),
  // Track D: 10, 13 or 17 digits; Bangla name for the guardian profile
  nidNumber: nidSchema,
  nameBn: banglaNameSchema,
  emergencyPhone: z.string().optional().nullable(),
  // IDs of existing students to link as this guardian's children.
  studentIds: z.array(z.string()).optional().nullable(),
});

export const UpdateUserSchema = CreateUserSchema.partial().omit({ password: true });

export const ChangePasswordSchema = z.object({
  oldPassword: z.string().min(1, 'Old password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters long'),
});
