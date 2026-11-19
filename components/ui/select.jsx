'use client';

import { Check, ChevronDown } from 'lucide-react';
import { Select as SelectPrimitive } from '@base-ui/react/select';

export function Select({ id, value, onValueChange, options, disabled = false, className = '' }) {
  return <SelectPrimitive.Root disabled={disabled} value={value} onValueChange={onValueChange}>
    <SelectPrimitive.Trigger id={id} className={`select-trigger ${className}`}>
      <SelectPrimitive.Value>{selected => options.find(option => option.value === selected)?.label ?? options[0]?.label}</SelectPrimitive.Value>
      <SelectPrimitive.Icon className="select-chevron"><ChevronDown size={15}/></SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner className="select-positioner" sideOffset={5}>
        <SelectPrimitive.Popup className="select-popup">
          <SelectPrimitive.List>
            {options.map(option => <SelectPrimitive.Item className="select-option" value={option.value} key={option.value}>
              <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
              <SelectPrimitive.ItemIndicator className="select-option-check"><Check size={14}/></SelectPrimitive.ItemIndicator>
            </SelectPrimitive.Item>)}
          </SelectPrimitive.List>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  </SelectPrimitive.Root>;
}
