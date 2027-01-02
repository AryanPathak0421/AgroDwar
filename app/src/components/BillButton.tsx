import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Dialog } from './Dialog';
import { billHtml } from '../bill';
import { Booking, totalOf } from '../data/bookings';
import NativePrint from '../specs/NativePrint';
import { useApp } from '../state/AppState';
import PrimaryButton from './PrimaryButton';

/** Opens the bill in the print page of the phone, to save it as a PDF or to print it. */
export default function BillButton({ booking: b, style }: { booking: Booking; style?: StyleProp<ViewStyle> }) {
  const { name } = useApp();
  if (!NativePrint || b.cancelled || totalOf(b) <= 0) {
    return null;
  }
  const open = () =>
    NativePrint!.print(`AgroTotal-Bill-${b.id}`, billHtml(b, name)).catch(() =>
      Dialog.alert('Bill not opened', 'This phone could not open the print page. Please try again.', undefined, { icon: 'pdf' }),
    );
  return <PrimaryButton variant="outline" icon="pdf" label="Bill (PDF)" style={style} onPress={open} />;
}
