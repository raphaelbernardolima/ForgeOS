import React from 'react';
import { SerralheriaProvider } from '@/modules/erp/context/SerralheriaContext';
import { AppLayout } from '@/modules/erp/ui/layout/AppLayout';

export default function App() {
  return (
    <SerralheriaProvider>
      <AppLayout />
    </SerralheriaProvider>
  );
}
