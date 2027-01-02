import type {
  CreateElicitationRequest,
  CreateElicitationResponse,
  ElicitationPropertySchema,
} from '@agentclientprotocol/sdk/experimental/v2';

import type {
  QuestionAnswerDto,
  QuestionDto,
} from '@murr/contracts/daemon/chats';

type Value = string | number | boolean | string[];
type Option = QuestionDto['options'][number] & Readonly<{ value: string }>;
type Choices = Readonly<{ options: Option[]; multiSelect: boolean }>;

type Form = Readonly<{
  questions: QuestionDto[];
  /** `null` — пользователь не стал отвечать. */
  toResponse: (
    answers: readonly QuestionAnswerDto[] | null,
  ) => CreateElicitationResponse;
}>;

/** Поле для своего ответа рядом с вариантами. Так называет его адаптер Claude. */
export const ownAnswerKey = (key: string): string => `${key}_custom`;

/** Форма ACP как вопросы. `null`, если показать её нельзя. */
export const readElicitationForm = (
  request: CreateElicitationRequest,
): Form | null => {
  if (request.mode !== 'form' || !('requestedSchema' in request)) return null;
  const { properties } = request.requestedSchema as {
    properties: Record<string, ElicitationPropertySchema>;
  };
  const keys = Object.keys(properties);
  const questionKeys = keys.filter(
    (key) => !keys.some((other) => ownAnswerKey(other) === key),
  );
  const choices = new Map(
    questionKeys.map((key) => [key, readChoices(properties[key]!)]),
  );
  if (!choices.size || [...choices.values()].includes(null)) return null;

  const isSingle = questionKeys.length === 1;
  const questions = questionKeys.map((key): QuestionDto => {
    const { title, description } = properties[key] as {
      title?: string | null;
      description?: string | null;
    };
    const { options, multiSelect } = choices.get(key)!;
    const text = isSingle ? request.message : description || title || key;
    return {
      id: key,
      header: title && title !== text ? title : null,
      text,
      options: options.map(({ label, description: details }) => ({
        label,
        description: details,
      })),
      multiSelect,
      allowsOwnAnswer: !options.length || ownAnswerKey(key) in properties,
    };
  });

  const toContent = (answers: readonly QuestionAnswerDto[]) =>
    Object.fromEntries(
      answers.flatMap(({ questionId, selected, text }) => {
        const { options, multiSelect } = choices.get(questionId)!;
        const values = selected.map(
          (label) => options.find((option) => option.label === label)!.value,
        );
        const entries: [string, Value][] = [];
        const { type } = properties[questionId]!;
        if (multiSelect) entries.push([questionId, values]);
        else if (values[0] !== undefined)
          entries.push([questionId, toValue(type, values[0])]);
        if (text !== null)
          entries.push(
            options.length
              ? [ownAnswerKey(questionId), text]
              : [questionId, toValue(type, text)],
          );
        return entries;
      }),
    );

  return {
    questions,
    toResponse: (answers) =>
      answers
        ? { action: 'accept', content: toContent(answers) }
        : { action: 'decline' },
  };
};

/** `null`, если это поле неизвестного вида. */
const readChoices = (property: ElicitationPropertySchema): Choices | null => {
  switch (property.type) {
    case 'string': {
      const { oneOf, enum: values } = property as {
        oneOf?: TitledOption[] | null;
        enum?: string[] | null;
      };
      return { options: readOptions(oneOf, values), multiSelect: false };
    }
    case 'array': {
      const { items } = property as {
        items: { anyOf?: TitledOption[]; enum?: string[] };
      };
      const options = readOptions(items.anyOf, items.enum);
      return options.length ? { options, multiSelect: true } : null;
    }
    case 'boolean':
      return { options: readOptions(YES_OR_NO), multiSelect: false };
    case 'number':
    case 'integer':
      return { options: [], multiSelect: false };
    default:
      return null;
  }
};

type TitledOption = Readonly<{
  const: string;
  title: string;
  description?: string | null;
}>;

const YES_OR_NO: TitledOption[] = [
  { const: 'true', title: 'Yes' },
  { const: 'false', title: 'No' },
];

/** Ответ называет вариант по подписи, поэтому повторов среди них быть не может. */
const readOptions = (
  titled: readonly TitledOption[] | null | undefined,
  values?: readonly string[] | null,
): Option[] => {
  const options =
    titled ?? (values ?? []).map((value) => ({ const: value, title: value }));
  const titles = options.map(({ title }) => title);
  const areTitlesUnique =
    !titles.includes('') && new Set(titles).size === titles.length;
  return options.map((option) => ({
    label: areTitlesUnique ? option.title : option.const,
    description: ('description' in option && option.description) || null,
    value: option.const,
  }));
};

const toValue = (type: string, text: string): Value => {
  if (type === 'boolean') return text === 'true';
  const isNumber = type === 'number' || type === 'integer';
  return isNumber && Number.isFinite(Number(text)) ? Number(text) : text;
};
