// Keep v6 wire values stable. Only the codec handles positional arguments.
type PlainChoice = 'ok' | 'laststand' | 'feast' | 'xmasgary' | 'gary_join' | 'gary_insider';
export type ChoiceAction = PlainChoice | { type: 'recruit' | 'decline'; visitorId: number } | { type: 'bail'; crewId: number; cash: number;
  hours?: number } | { type: 'wait' | 'cut'; crewId: number } | { type: 'hijinx'; key: string; index: number; crewId: number };

export function encodeChoice(action: ChoiceAction): string {
  if (typeof action === 'string') return action;
  switch (action.type) {
    case 'recruit':
    case 'decline':
      return `${action.type}:${action.visitorId}`;
    case 'wait':
    case 'cut':
      return `${action.type}:${action.crewId}`;
    case 'bail':
      return `bail:${action.crewId}:${action.cash}` + (action.hours === undefined ? '' : `:${action.hours}`);
    case 'hijinx':
      return `hijinx:${action.key}:${action.index}:${action.crewId}`;
  }
}

export function decodeChoice(raw: string): ChoiceAction {
  const [type, a, b, c] = raw.split(':');
  const id = Number(a);
  const valid = (n: number) => Number.isSafeInteger(n) && n >= 0;
  switch (type) {
    case 'ok':
    case 'laststand':
    case 'feast':
    case 'xmasgary':
    case 'gary_join':
    case 'gary_insider':
      if (raw === type) return type;
      break;
    case 'recruit':
    case 'decline':
      if (valid(id) && a && !b) return { type, visitorId: id };
      break;
    case 'wait':
    case 'cut':
      if (valid(id) && a && !b) return { type, crewId: id };
      break;
    case 'bail':
      if (valid(id) && a && b && valid(+b) && (c === undefined || valid(+c)))
        return { type, crewId: id, cash: +b, hours: c === undefined ? undefined : +c };
      break;
    case 'hijinx':
      if (a && b && c && valid(+b) && valid(+c)) return { type, key: a, index: +b, crewId: +c };
  }
  throw new Error('Invalid choice in save');
}
