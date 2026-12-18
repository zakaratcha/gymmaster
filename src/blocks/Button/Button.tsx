import { cn } from '@bem-react/classname';
import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes, FC, ReactNode } from 'react';

import './Button.scss';

const cnButton = cn('Button');

type ButtonColor = 'primary' | 'secondary' | 'danger' | 'ghost' | 'default';

type ButtonSize = 'm' | 's';

type ButtonProps = {
  readonly className?: string;
  readonly color?: ButtonColor;
  readonly size?: ButtonSize;
  readonly asChild?: boolean;
  readonly startIcon?: ReactNode;
  readonly endIcon?: ReactNode;
  readonly children?: ReactNode;
} & Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-expanded' | 'aria-label' | 'disabled' | 'form' | 'onClick' | 'type'
>;

export const Button: FC<ButtonProps> = ({
  className,
  color = 'default',
  size = 'm',
  asChild = false,
  startIcon,
  endIcon,
  children,
  disabled,
  onClick,
  type = 'button',
  'aria-expanded': ariaExpanded,
  'aria-label': ariaLabel,
  form
}) => {
  const buttonClassName = cnButton(
    { color: color === 'default' ? undefined : color, size: size === 'm' ? undefined : size },
    [className]
  );

  if (asChild) {
    return (
      <Slot className={buttonClassName} onClick={onClick}>
        {children}
      </Slot>
    );
  }

  return (
    <button
      aria-expanded={ariaExpanded}
      aria-label={ariaLabel}
      className={buttonClassName}
      disabled={disabled}
      form={form}
      onClick={onClick}
      type={type}
    >
      {startIcon == null ? null : (
        <span aria-hidden='true' className={cnButton('StartIcon')}>
          {startIcon}
        </span>
      )}
      <span className={cnButton('Label')}>{children}</span>
      {endIcon == null ? null : (
        <span aria-hidden='true' className={cnButton('EndIcon')}>
          {endIcon}
        </span>
      )}
    </button>
  );
};
