import type { ParameterDecoratorOptions } from '@nestjs/common';

export type ValidatorResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

type ValidatorSchemaResult<T> =
  | { readonly value: T; readonly issues?: never }
  | { readonly issues: ReadonlyArray<{ readonly message: string }> };

/** Минимальный тип Standard Schema v1: `@standard-schema/spec` не объявлен в зависимостях проекта. */
export type ValidatorSchema<T> = {
  readonly '~standard': {
    readonly version: 1;
    readonly vendor: string;
    validate(value: unknown): ValidatorSchemaResult<T>;
  };
};

type BodySchema = NonNullable<ParameterDecoratorOptions['schema']>;

/** Валидатор `validate*Input` как схема для `@Body({ schema })`: отказ — одна проблема с текстом валидатора. */
export function validatorSchema<T>(validate: (input: unknown) => ValidatorResult<T>): ValidatorSchema<T> {
  const schema: ValidatorSchema<T> = {
    '~standard': {
      version: 1,
      vendor: 'gymmaster',
      validate(value) {
        const result = validate(value);
        return result.ok ? { value: result.value } : { issues: [{ message: result.error }] };
      }
    }
  };

  return schema satisfies BodySchema;
}
