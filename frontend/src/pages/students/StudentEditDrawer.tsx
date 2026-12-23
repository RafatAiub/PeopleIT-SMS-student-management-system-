import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import apiClient from '../../api/client';
import { Drawer } from '../../components/ui/Drawer';
import { PropertyFieldsForm, useFormProperties } from '../../components/properties/PropertyFieldsForm';
import { fieldErrors } from '../../lib/properties.api';
import { toPayload as propertyPayload, validateForm as validateProperties, type PropertyValues } from '../../lib/properties';
import { Button } from '../../components/ui/Button';
import { Input, Select, Textarea } from '../../components/ui/Input';
import {
  BLOOD_GROUPS,
  RELIGIONS,
  ClassMeta,
  EditFormData,
  emptyEditFormData,
  isDepartmentRequiredForClass,
  validateEditField,
} from './studentFormUtils';
import { BdStudentFields } from '../../components/bd/BdStudentFields'; // Track D
import {
  bdStudentFromApi,
  bdStudentPayload,
  checkBdMobile,
  emptyBdStudent,
  normalizeBdMobile,
  validateBdStudent,
  type BdStudentValues,
} from '../../lib/bdFields';
import FileUrlField from '@/components/common/FileUrlField';
import { ACCEPT_IMAGES } from '@/lib/files.logic';
import { useT } from '@/i18n';

interface SectionMeta {
  id: string;
  name: string;
}

// Extra fields a STUDENT may edit about themselves via PUT /students/me
// (backend SelfUpdateStudentDto). Staff mode does not use these.
interface SelfEditExtras {
  permanentAddress: string;
  hobbies: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
}

const emptySelfExtras: SelfEditExtras = {
  permanentAddress: '',
  hobbies: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
  emergencyContactRelation: '',
};

interface StudentEditDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  /** 'staff' exposes class/section/roll/status; 'student' is personal-data only (self-service). */
  mode: 'staff' | 'student';
  student: any | null;
  /** Only needed in 'staff' mode, for the class picker + department requirement rule. */
  classes?: ClassMeta[];
  onSaved: () => void;
}

export const StudentEditDrawer: React.FC<StudentEditDrawerProps> = ({
  isOpen,
  onClose,
  mode,
  student,
  classes = [],
  onSaved,
}) => {
  const t = useT();
  const isStudentMode = mode === 'student';
  // Track D: Bangladesh details (staff mode only).
  const [bd, setBd] = useState<BdStudentValues>(emptyBdStudent);
  const [bdErrors, setBdErrors] = useState<Record<string, string>>({});
  const [formData, setFormData] = useState<EditFormData>(emptyEditFormData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [availableSections, setAvailableSections] = useState<SectionMeta[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selfExtras, setSelfExtras] = useState<SelfEditExtras>(emptySelfExtras);
  // T17 custom properties (staff mode only).
  const { definitions: propertyDefs } = useFormProperties('STUDENT');
  const [props, setProps] = useState<PropertyValues>({});
  const [propErrors, setPropErrors] = useState<Record<string, string>>({});

  const fetchSectionsForEdit = async (classId: string, selectFirst: boolean) => {
    if (!classId) {
      setAvailableSections([]);
      setFormData((prev) => ({ ...prev, sectionId: '' }));
      return;
    }
    try {
      const res = await apiClient.get(`/students/meta/sections?classId=${classId}`);
      const sections: SectionMeta[] = res.data.data || [];
      setAvailableSections(sections);
      if (selectFirst) {
        setFormData((prev) => ({ ...prev, sectionId: sections.length > 0 ? sections[0].id : '' }));
      }
    } catch (err) {
      console.error('Failed to load sections', err);
    }
  };

  useEffect(() => {
    if (!isOpen || !student) return;
    setErrors({});
    setBd(bdStudentFromApi(student));
    setBdErrors({});
    setPropErrors({});
    setProps(student.customFields && typeof student.customFields === 'object' ? { ...student.customFields } : {});
    const studentClassId = student.class?.id || '';

    // Students only edit their own personal fields — class/section are
    // staff-managed, and /students/meta/sections is a staff-only endpoint
    // that would 403 for a STUDENT caller here.
    if (!isStudentMode && studentClassId) {
      fetchSectionsForEdit(studentClassId, false).then(() => {
        setFormData((prev) => ({ ...prev, sectionId: student.section?.id || '' }));
      });
    } else {
      setAvailableSections([]);
    }

    setFormData({
      firstName: student.firstName || '',
      lastName: student.lastName || '',
      email: student.email || '',
      phone: student.phone || '',
      gender: student.gender || 'MALE',
      classId: studentClassId,
      sectionId: student.section?.id || '',
      rollNumber: student.rollNumber || '',
      department: student.department || '',
      status: student.status || 'ACTIVE',
      address: student.address || '',
      bloodGroup: student.bloodGroup || '',
      religion: student.religion || '',
      nationality: student.nationality || 'Bangladeshi',
      avatarUrl: student.avatarUrl || student.user?.avatarUrl || '',
    });
    setSelfExtras({
      permanentAddress: student.permanentAddress || '',
      hobbies: student.hobbies || '',
      emergencyContactName: student.emergencyContactName || '',
      emergencyContactPhone: student.emergencyContactPhone || '',
      emergencyContactRelation: student.emergencyContactRelation || '',
    });
  }, [isOpen, student, isStudentMode]);

  const handleSelfExtraChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setSelfExtras((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    const nextFormState = { ...formData, [name]: value };
    setFormData(nextFormState);
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));

    if (name === 'classId') {
      fetchSectionsForEdit(value, true);
      setErrors((prev) => ({
        ...prev,
        department: validateEditField('department', nextFormState.department, nextFormState, classes),
      }));
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setErrors((prev) => ({ ...prev, [name]: validateEditField(name, value, formData, classes) }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return;

    // A student can only change contact/self-service fields, so only those
    // are validated in student mode (name/email are read-only there).
    const fieldsToValidate = isStudentMode
      ? []
      : ['firstName', 'lastName', 'email', 'department'];
    const nextErrors: Record<string, string> = {};
    for (const field of fieldsToValidate) {
      const err = validateEditField(field, (formData as any)[field] || '', formData, classes);
      if (err) nextErrors[field] = err;
    }
    const phoneErr = checkBdMobile(formData.phone);
    if (phoneErr) nextErrors.phone = phoneErr;
    if (isStudentMode) {
      const emErr = checkBdMobile(selfExtras.emergencyContactPhone);
      if (emErr) nextErrors.emergencyContactPhone = emErr;
    }
    const bdErrs = isStudentMode ? {} : validateBdStudent(bd, !!student.nidHidden);
    setBdErrors(bdErrs);
    if (Object.keys(bdErrs).length > 0 && Object.keys(nextErrors).length === 0) {
      (e.target as HTMLFormElement).querySelector<HTMLElement>(`[name="${Object.keys(bdErrs)[0]}"]`)?.focus();
      toast.error('Please fix the highlighted fields');
      return;
    }
    const invalidFields = [...fieldsToValidate, 'phone', 'emergencyContactPhone'];
    const nextPropErrors = isStudentMode ? {} : validateProperties(propertyDefs, props, 'edit');
    setPropErrors(nextPropErrors);
    if (Object.keys(nextPropErrors).length > 0 && Object.keys(nextErrors).length === 0) {
      toast.error('Please fix the highlighted fields');
      return;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstInvalidField = invalidFields.find((f) => nextErrors[f]);
      if (firstInvalidField) {
        (e.target as HTMLFormElement).querySelector<HTMLElement>(`[name="${firstInvalidField}"]`)?.focus();
      }
      toast.error('Please fix the highlighted fields');
      return;
    }

    setIsSubmitting(true);

    // Student self-service goes to PUT /students/me, which accepts ONLY these
    // safe fields (PUT /students/:id is staff-only and returned 403 here).
    // Empty strings clear a value (null) so a student can remove old data.
    const orNull = (v: string) => (v.trim() ? v.trim() : null);
    const payload: any = isStudentMode
      ? {
          phone: formData.phone.trim() ? normalizeBdMobile(formData.phone) : null,
          address: orNull(formData.address),
          permanentAddress: orNull(selfExtras.permanentAddress),
          avatarUrl: formData.avatarUrl || undefined,
          hobbies: orNull(selfExtras.hobbies),
          emergencyContactName: orNull(selfExtras.emergencyContactName),
          emergencyContactPhone: selfExtras.emergencyContactPhone.trim() ? normalizeBdMobile(selfExtras.emergencyContactPhone) : null,
          emergencyContactRelation: orNull(selfExtras.emergencyContactRelation),
        }
      : {
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email || undefined,
          phone: formData.phone.trim() ? normalizeBdMobile(formData.phone) : undefined,
          gender: formData.gender,
          rollNumber: formData.rollNumber || undefined,
          department: formData.department || undefined,
          status: formData.status,
          classId: formData.classId || undefined,
          sectionId: formData.sectionId || undefined,
          address: formData.address || undefined,
          bloodGroup: formData.bloodGroup || undefined,
          religion: formData.religion || undefined,
          nationality: formData.nationality || undefined,
          avatarUrl: formData.avatarUrl || undefined,
          ...bdStudentPayload(bd, !!student.nidHidden),
          ...(propertyDefs.length ? { customFields: propertyPayload(propertyDefs, props, 'edit') } : {}),
        };

    try {
      await apiClient.put(isStudentMode ? '/students/me' : `/students/${student.id}`, payload);
      toast.success('Profile updated successfully');
      onClose();
      onSaved();
    } catch (error: any) {
      console.error('Failed to update student', error);
      setPropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to update student');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Drawer
      isOpen={isOpen && !!student}
      onClose={onClose}
      title={isStudentMode ? t('Edit Personal Data') : t('Edit Student Profile')}
      width="lg"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="student-edit-form" variant="primary" isLoading={isSubmitting}>
            {isSubmitting ? 'Saving…' : isStudentMode ? 'Save Profile' : 'Update Student'}
          </Button>
        </>
      }
    >
      <form id="student-edit-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label={t('First Name')}
            name="firstName"
            required={!isStudentMode}
            disabled={isStudentMode}
            value={formData.firstName}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.firstName}
          />
          <Input
            label={t('Last Name')}
            name="lastName"
            required={!isStudentMode}
            disabled={isStudentMode}
            value={formData.lastName}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.lastName}
          />
        </div>
        {isStudentMode && (
          <p className="text-xs text-slate-500 dark:text-slate-400 -mt-2">
            Name, gender, blood group, religion and nationality are managed by the school office. Contact them to change these.
          </p>
        )}

        {!isStudentMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Class"
              name="classId"
              value={formData.classId}
              onChange={handleChange}
              placeholder="-- No Class Assigned --"
              options={classes.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              label="Section"
              name="sectionId"
              value={formData.sectionId}
              onChange={handleChange}
              disabled={!formData.classId}
              placeholder={t('-- Select Section --')}
              options={availableSections.map((s) => ({ value: s.id, label: s.name }))}
            />
          </div>
        )}

        {!isStudentMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Roll Number"
              name="rollNumber"
              placeholder="e.g. 15"
              value={formData.rollNumber}
              onChange={handleChange}
            />
            <Select
              label="Status"
              name="status"
              value={formData.status}
              onChange={handleChange}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'INACTIVE', label: 'Inactive' },
                { value: 'GRADUATED', label: 'Graduated' },
                { value: 'TRANSFERRED', label: 'Transferred' },
              ]}
            />
          </div>
        )}

        {!isStudentMode && isDepartmentRequiredForClass(formData.classId, classes) && (
          <Select
            label="Department"
            name="department"
            required
            value={formData.department}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.department}
            helperText={!errors.department ? 'Required for Class 9 & 10 students' : undefined}
            placeholder="Select Department"
            options={[
              { value: 'Science', label: 'Science' },
              { value: 'Commerce', label: 'Commerce' },
              { value: 'Arts', label: 'Arts' },
            ]}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Gender"
            name="gender"
            value={formData.gender}
            disabled={isStudentMode}
            onChange={handleChange}
            options={[
              { value: 'MALE', label: 'Male' },
              { value: 'FEMALE', label: 'Female' },
              { value: 'OTHER', label: 'Other' },
            ]}
          />
          <Input
            label="Phone"
            name="phone"
            placeholder="01XXXXXXXXX"
            value={formData.phone}
            onChange={handleChange}
            error={errors.phone}
          />
        </div>

        {!isStudentMode && (
          <Input
            label="Email"
            type="email"
            name="email"
            placeholder="e.g. john.doe@school.edu"
            value={formData.email}
            onChange={handleChange}
            onBlur={handleBlur}
            error={errors.email}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label={t('Blood Group')}
            name="bloodGroup"
            value={formData.bloodGroup}
            disabled={isStudentMode}
            onChange={handleChange}
            placeholder={t('Select Blood Group')}
            options={BLOOD_GROUPS.map((b) => ({ value: b, label: b }))}
          />
          <Select
            label="Religion"
            name="religion"
            value={formData.religion}
            disabled={isStudentMode}
            onChange={handleChange}
            placeholder="Select Religion"
            options={RELIGIONS.map((r) => ({ value: r, label: r }))}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Nationality"
            name="nationality"
            placeholder="e.g. Bangladeshi"
            value={formData.nationality}
            disabled={isStudentMode}
            onChange={handleChange}
          />
          <FileUrlField label="Profile Photo" value={formData.avatarUrl} onChange={(u) => setFormData((prev) => ({ ...prev, avatarUrl: u }))} purpose="avatar" entityType="student" entityId={student?.id} accept={ACCEPT_IMAGES} capture />
        </div>

        <Textarea
          label="Address"
          name="address"
          rows={2}
          value={formData.address}
          onChange={handleChange}
          placeholder="Enter permanent address"
        />

        {isStudentMode && (
          <>
            <Textarea
              label={t('Permanent Address')}
              name="permanentAddress"
              rows={2}
              maxLength={500}
              value={selfExtras.permanentAddress}
              onChange={handleSelfExtraChange}
            />
            <Input
              label="Hobbies"
              name="hobbies"
              maxLength={200}
              placeholder="e.g. Reading, Football"
              value={selfExtras.hobbies}
              onChange={handleSelfExtraChange}
            />
            <div>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-2">Emergency Contact</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  label="Name"
                  name="emergencyContactName"
                  maxLength={150}
                  value={selfExtras.emergencyContactName}
                  onChange={handleSelfExtraChange}
                />
                <Input
                  label="Phone"
                  name="emergencyContactPhone"
                  maxLength={20}
                  value={selfExtras.emergencyContactPhone}
                  onChange={handleSelfExtraChange}
                  error={errors.emergencyContactPhone}
                />
                <Input
                  label="Relation"
                  name="emergencyContactRelation"
                  maxLength={50}
                  placeholder="e.g. Uncle"
                  value={selfExtras.emergencyContactRelation}
                  onChange={handleSelfExtraChange}
                />
              </div>
            </div>
          </>
        )}
        {!isStudentMode && student && (
          <BdStudentFields values={bd} onChange={setBd} errors={bdErrors} setErrors={setBdErrors} nidHidden={!!student.nidHidden} />
        )}
        {!isStudentMode && student && (
          <PropertyFieldsForm
            entity="STUDENT"
            mode="edit"
            values={props}
            onChange={setProps}
            errors={propErrors}
            recordId={student.id}
            recordBranchId={student.branch?.id ?? null}
          />
        )}
      </form>
    </Drawer>
  );
};
