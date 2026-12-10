import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

/** Old Settings → Custom fields URL: forwards to Settings → Properties, keeping ?object= (default STUDENT). */
const CustomFieldsRedirect: React.FC = () => {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (!params.get('object')) params.set('object', params.get('entity') ?? 'STUDENT');
  params.delete('entity');
  return <Navigate to={`/settings/properties?${params.toString()}`} replace />;
};

export default CustomFieldsRedirect;
