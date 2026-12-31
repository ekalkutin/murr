import type {
  FieldPath,
  FieldValues,
  UseFormGetValues,
  UseFormSetError,
} from 'react-hook-form';

import { apiErrorOf } from '../api';

import { errorKey, isKnownCode, type ServerErrorCode } from './error-key';
import type { FormError } from './use-error-text';

type Form<Values extends FieldValues> = {
  getValues: UseFormGetValues<Values>;
  setError: UseFormSetError<Values>;
};

/** Shows a failed request next to the fields it is about, or in `root`. */
export const setApiError = <Values extends FieldValues>(
  { getValues, setError }: Form<Values>,
  error: unknown,
  fieldByCode: Partial<Record<ServerErrorCode, FieldPath<Values>>> = {},
) => {
  const { code = '', params, fields = {} } = apiErrorOf(error) ?? {};
  const isFormField = (name: string): name is FieldPath<Values> =>
    getValues(name as FieldPath<Values>) !== undefined;

  const invalidFields = Object.keys(fields).filter(isFormField);
  invalidFields.forEach((name, index) =>
    setError(name, { message: fields[name] }, { shouldFocus: index === 0 }),
  );
  if (invalidFields.length > 0) return;

  const field = isKnownCode(code) ? fieldByCode[code] : undefined;
  // React Hook Form keeps `params` in the error, although its types omit them.
  const formError: FormError = { message: errorKey(error), params };
  setError(field ?? 'root', formError, { shouldFocus: true });
};
