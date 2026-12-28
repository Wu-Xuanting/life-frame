import React from 'react';

interface AccordionProps {
  open: boolean;
  children: React.ReactNode;
}

export function Accordion({ open, children }: AccordionProps) {
  return (
    <div
      className={`accordion ${open ? '' : 'pointer-events-none'}`}
      data-open={open ? 'true' : 'false'}
      aria-hidden={!open}
    >
      <div className="accordion-inner">{children}</div>
    </div>
  );
}
