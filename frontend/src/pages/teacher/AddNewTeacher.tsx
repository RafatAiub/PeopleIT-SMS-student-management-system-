import React, { useState } from 'react';
import { User, Phone, Briefcase, ShieldCheck, Upload } from 'lucide-react';
import apiClient from '../../api/client';
import toast from 'react-hot-toast';
import { Button, Card, CardHeader, Input, Checkbox, PageHeader, Alert } from '../../components/ui';
import FileUrlField from '@/components/common/FileUrlField';
import { ACCEPT_IMAGES } from '@/lib/files.logic';
import { PropertyFieldsForm, useFormProperties } from '@/components/properties/PropertyFieldsForm';
import { ManagePropertiesLink } from '@/components/properties/ManagePropertiesLink';
import { fieldErrors } from '@/lib/properties.api';
import { initialValues, toPayload as propertyPayload, validateForm as validateProperties, type PropertyValues } from '@/lib/properties';
import { useT } from '@/i18n';

const emptyFormData = () => ({
  firstName: '',
  lastName: '',
  gender: 'MALE',
  email: '',
  password: '',
  phone: '',
  avatarUrl: '',
  dateOfBirth: '',
  qualification: '',
  address: '',
  permanentAddress: '',
  canManageStudents: false,
});

const AddNewTeacher = () => {
  const t = useT();
  const [formData, setFormData] = useState(emptyFormData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  // T17 custom properties of TEACHER.
  const { definitions: propertyDefs } = useFormProperties('TEACHER');
  const [props, setProps] = useState<PropertyValues>({});
  const [propErrors, setPropErrors] = useState<Record<string, string>>({});
  React.useEffect(() => {
    if (propertyDefs.length) setProps((p) => (Object.keys(p).length ? p : initialValues(propertyDefs)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyDefs.length]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }));
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!formData.firstName.trim()) errs.firstName = 'First name is required';
    if (!formData.lastName.trim()) errs.lastName = 'Last name is required';
    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) errs.email = 'Enter a valid email address';
    if (!formData.password || formData.password.length < 8) errs.password = 'Password must be at least 8 characters';
    setErrors(errs);
    const pErrs = validateProperties(propertyDefs, props, 'create');
    setPropErrors(pErrs);
    return Object.keys(errs).length === 0 && Object.keys(pErrs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      toast.error('Please fix the highlighted fields');
      return;
    }
    setSubmitting(true);
    try {
      await apiClient.post('/users', {
        role: 'TEACHER',
        firstName: formData.firstName,
        lastName: formData.lastName,
        gender: formData.gender,
        email: formData.email,
        password: formData.password,
        phone: formData.phone || undefined,
        avatarUrl: formData.avatarUrl || undefined,
        dateOfBirth: formData.dateOfBirth || undefined,
        qualification: formData.qualification || undefined,
        address: formData.address || undefined,
        permanentAddress: formData.permanentAddress || undefined,
        canManageStudents: formData.canManageStudents,
        ...(propertyDefs.length ? { customFields: propertyPayload(propertyDefs, props, 'create') } : {}),
      });
      toast.success('Teacher added successfully');
      setFormData(emptyFormData());
      setErrors({});
      setProps(initialValues(propertyDefs));
      setPropErrors({});
    } catch (error: any) {
      console.error('Failed to create teacher', error);
      setPropErrors(fieldErrors(error));
      toast.error(error.response?.data?.errors?.[0]?.message || error.response?.data?.message || 'Failed to create teacher');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('Add New Teacher')} description={t('Register a new teacher account.')} actions={<ManagePropertiesLink object="TEACHER" />} />

      <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
        {/* Personal */}
        <Card>
          <CardHeader icon={<User className="w-4 h-4" />} title={t('Personal Information')} description={t('Name, gender and date of birth.')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="teacher-first-name"
              name="firstName"
              label={t('First Name')}
              required
              value={formData.firstName}
              onChange={handleChange}
              placeholder={t('First Name')}
              error={errors.firstName}
            />
            <Input
              id="teacher-last-name"
              name="lastName"
              label={t('Last Name')}
              required
              value={formData.lastName}
              onChange={handleChange}
              placeholder={t('Last Name')}
              error={errors.lastName}
            />
            <div>
              <label className="field-label">Gender <span className="text-red-600 dark:text-red-400 ml-0.5" aria-hidden>*</span></label>
              <div className="flex items-center gap-6 h-10">
                {(['MALE', 'FEMALE'] as const).map((g) => (
                  <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="radio"
                      name="gender"
                      checked={formData.gender === g}
                      onChange={() => setFormData((p) => ({ ...p, gender: g }))}
                      className="w-4 h-4 accent-primary-500 cursor-pointer"
                    />
                    {g.charAt(0) + g.slice(1).toLowerCase()}
                  </label>
                ))}
              </div>
            </div>
            <Input
              id="teacher-dob"
              name="dateOfBirth"
              type="date"
              label={t('Date of Birth')}
              value={formData.dateOfBirth}
              onChange={handleChange}
            />
            <div className="sm:col-span-2">
              <FileUrlField label="Photo" value={formData.avatarUrl} onChange={(u) => setFormData((prev) => ({ ...prev, avatarUrl: u }))} purpose="avatar" accept={ACCEPT_IMAGES} capture />
            </div>
          </div>
        </Card>

        {/* Contact */}
        <Card>
          <CardHeader icon={<Phone className="w-4 h-4" />} title={t('Contact Information')} description={t('How to reach this teacher.')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="teacher-phone"
              name="phone"
              label="Mobile"
              value={formData.phone}
              onChange={handleChange}
              placeholder="Mobile"
            />
            <div className="hidden sm:block" aria-hidden />
            <Input
              id="teacher-address"
              name="address"
              label={t('Current Address')}
              value={formData.address}
              onChange={handleChange}
              placeholder={t('Current Address')}
            />
            <Input
              id="teacher-permanent-address"
              name="permanentAddress"
              label={t('Permanent Address')}
              value={formData.permanentAddress}
              onChange={handleChange}
              placeholder={t('Permanent Address')}
            />
          </div>
        </Card>

        {/* Professional */}
        <Card>
          <CardHeader icon={<Briefcase className="w-4 h-4" />} title={t('Professional Information')} description={t('Qualification and permissions.')} />
          <div className="space-y-4">
            <Input
              id="teacher-qualification"
              name="qualification"
              label="Qualification"
              value={formData.qualification}
              onChange={handleChange}
              placeholder="Qualification"
              containerClassName="sm:max-w-md"
            />
            <Checkbox
              label={t('Grant permission to manage students and parents')}
              checked={formData.canManageStudents}
              onChange={(e) => setFormData((p) => ({ ...p, canManageStudents: e.target.checked }))}
            />
            <Alert tone="info">
              {t("By giving the permission of manage student and parent to teacher, teacher can manage student's and parent's data.")}
            </Alert>
          </div>
        </Card>

        {/* Account */}
        <Card>
          <CardHeader icon={<ShieldCheck className="w-4 h-4" />} title="Account" description={t('Login email and password.')} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="teacher-email"
              name="email"
              type="email"
              autoComplete="off"
              label="Email"
              required
              value={formData.email}
              onChange={handleChange}
              placeholder="Email"
              error={errors.email}
            />
            <Input
              id="teacher-password"
              name="password"
              type="password"
              autoComplete="new-password"
              label={t('Login Password')}
              required
              minLength={8}
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••"
              error={errors.password}
            />
          </div>
        </Card>

        <PropertyFieldsForm
          entity="TEACHER"
          mode="create"
          values={props}
          onChange={setProps}
          errors={propErrors}
          className="glass-card rounded-2xl p-5 space-y-4"
        />

        <div className="flex justify-end">
          <Button type="submit" variant="gradient" isLoading={submitting} fullWidth className="sm:w-auto">
            {submitting ? 'Adding...' : 'Submit'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default AddNewTeacher;
