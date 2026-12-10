import React from 'react';
import {
  AlignLeft,
  Banknote,
  Calendar,
  CalendarClock,
  ChevronDownSquare,
  CircleDot,
  Fingerprint,
  Hash,
  Image,
  Link,
  Link2,
  ListChecks,
  Mail,
  Paperclip,
  Percent,
  Phone,
  Sigma,
  ToggleLeft,
  Type,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { PropertyType } from '@/lib/properties';

const ICONS: Record<PropertyType, LucideIcon> = {
  text: Type,
  textarea: AlignLeft,
  number: Hash,
  phone: Phone,
  email: Mail,
  url: Link,
  date: Calendar,
  datetime: CalendarClock,
  select: ChevronDownSquare,
  multiselect: ListChecks,
  radio: CircleDot,
  boolean: ToggleLeft,
  currency: Banknote,
  percent: Percent,
  file: Paperclip,
  image: Image,
  user: UserRound,
  record: Link2,
  autoId: Fingerprint,
  formula: Sigma,
};

export const TypeIcon: React.FC<{ type: PropertyType; className?: string }> = ({ type, className = 'w-4 h-4' }) => {
  const Icon = ICONS[type] ?? Type;
  return <Icon className={className} aria-hidden />;
};
