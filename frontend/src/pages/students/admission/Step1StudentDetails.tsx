import React from 'react';
import { Input, Textarea } from '@/components/ui';
import { HOBBY_OPTIONS } from './validation';
import { BdStudentFields } from '@/components/bd/BdStudentFields';
import type { AdmissionFormApi } from './useAdmissionForm';
import { useT } from '@/i18n';

// Step 1: student's own identity + personal details + portal login. Same
// fields as the original form's first rows plus the "Login Credentials"
// section — only the class/section/category/roll/GR-number/documents fields
// moved to their own steps.
export const Step1StudentDetails: React.FC<{ form: AdmissionFormApi }> = ({ form }) => {
  const t = useT();
  const { createFormData: data, createErrors: errors, handleCreateChange, handleCreateBlur, toggleHobby } = form;

  return (
    <div className="space-y-4">
      {/* Row: First Name | Last Name | Mobile */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Input
          label={t('First Name')}
          required
          name="firstName"
          placeholder={t('First Name')}
          value={data.firstName}
          onChange={handleCreateChange}
          onBlur={handleCreateBlur}
          error={errors.firstName}
        />
        <Input
          label={t('Last Name')}
          required
          name="lastName"
          placeholder={t('Last Name')}
          value={data.lastName}
          onChange={handleCreateChange}
          onBlur={handleCreateBlur}
          error={errors.lastName}
        />
        <Input
          label="Mobile"
          name="phone"
          placeholder="01XXXXXXXXX"
          value={data.phone}
          onChange={handleCreateChange}
          onBlur={handleCreateBlur}
          error={errors.phone}
        />
      </div>

      {/* Row: Gender | Date of Birth */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Gender <span className="text-rose-500">*</span>
          </label>
          <div className="flex items-center gap-6 h-10">
            {(['MALE', 'FEMALE'] as const).map((g) => (
              <label key={g} className="flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="gender"
                  value={g}
                  checked={data.gender === g}
                  onChange={handleCreateChange}
                  className="w-4 h-4 accent-primary-500 cursor-pointer"
                />
                {g.charAt(0) + g.slice(1).toLowerCase()}
              </label>
            ))}
          </div>
        </div>
        <Input
          label={t('Date of Birth')}
          required
          type="date"
          name="dateOfBirth"
          value={data.dateOfBirth}
          onChange={handleCreateChange}
        />
      </div>

      {/* Login Credentials (not in the reference — required to create this app's student portal login) */}
      <div className="pt-1">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t('Login Credentials')}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t("Sets up the student's portal login. This account also appears under User Management.")}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Email"
            required
            type="email"
            name="email"
            autoComplete="off"
            placeholder="e.g. john.doe@school.edu"
            value={data.email}
            onChange={handleCreateChange}
            onBlur={handleCreateBlur}
            error={errors.email}
          />
          <Input
            label="Password"
            required
            type="password"
            name="password"
            autoComplete="new-password"
            minLength={8}
            placeholder="••••••••"
            value={data.password}
            onChange={handleCreateChange}
            onBlur={handleCreateBlur}
            error={errors.password}
          />
        </div>
      </div>

      {/* Row: Religion | Nationality (B123: "Caste" removed — not used in Bangladesh) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Input label="Religion" name="religion" placeholder="Religion" value={data.religion} onChange={handleCreateChange} />
        <Input
          label="Nationality"
          required
          name="nationality"
          placeholder="Nationality"
          value={data.nationality}
          onChange={handleCreateChange}
        />
      </div>

      {/* Row: Blood Group | Height | Weight */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            {t('Blood Group')} <span className="text-rose-500">*</span>
          </label>
          <select name="bloodGroup" value={data.bloodGroup} onChange={handleCreateChange} className="input-field">
            <option value="">{t('Select Blood Group')}</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
          </select>
        </div>
        <Input label="Height" required name="height" placeholder="Height" value={data.height} onChange={handleCreateChange} />
        <Input label="Weight" required name="weight" placeholder="Weight" value={data.weight} onChange={handleCreateChange} />
      </div>

      {/* Current Address (full width) */}
      <Input
        label={t('Current Address')}
        required
        name="address"
        placeholder={t('Current Address')}
        value={data.address}
        onChange={handleCreateChange}
      />

      {/* Permanent Address (full width) */}
      <Input
        label={t('Permanent Address')}
        required
        name="permanentAddress"
        placeholder={t('Permanent Address')}
        value={data.permanentAddress}
        onChange={handleCreateChange}
      />

      {/* Track D: Bangladesh details */}
      <BdStudentFields values={form.bdValues} onChange={form.setBdValues} errors={form.bdErrors} setErrors={form.setBdErrors} />

      {/* Health & emergency contact — optional, never blocks the wizard */}
      <div className="pt-1">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">{t('Health & Emergency Contact')}</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">{t('Optional. Shown to staff on the student profile.')}</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Textarea
            label={t('Medical Notes')}
            name="medicalNotes"
            rows={2}
            maxLength={2000}
            placeholder="e.g. Asthma, carries an inhaler"
            value={data.medicalNotes}
            onChange={handleCreateChange}
          />
          <Textarea
            label="Allergies"
            name="allergies"
            rows={2}
            maxLength={500}
            placeholder="e.g. Peanuts, penicillin"
            value={data.allergies}
            onChange={handleCreateChange}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
          <Input
            label={t('Emergency Contact Name')}
            name="emergencyContactName"
            maxLength={150}
            value={data.emergencyContactName}
            onChange={handleCreateChange}
          />
          <Input
            label={t('Emergency Contact Phone')}
            name="emergencyContactPhone"
            maxLength={20}
            value={data.emergencyContactPhone}
            onChange={handleCreateChange}
            onBlur={handleCreateBlur}
            error={errors.emergencyContactPhone}
          />
          <Input
            label="Relation"
            name="emergencyContactRelation"
            maxLength={50}
            placeholder="e.g. Uncle"
            value={data.emergencyContactRelation}
            onChange={handleCreateChange}
          />
        </div>
      </div>

      {/* Hobby */}
      <div>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Hobby</label>
        <div className="space-y-2">
          {HOBBY_OPTIONS.map((hobby) => (
            <label key={hobby} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={data.hobbies.includes(hobby)}
                onChange={() => toggleHobby(hobby)}
                className="w-4 h-4 rounded-sm accent-primary-500 cursor-pointer"
              />
              {hobby}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
};
