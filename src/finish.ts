import { KNOWN } from './data/samples';
import { tidy, type Draft, type Line, type Spot } from './line';
import { topicList } from './topics';

/** A finished line out of a draft. `at` also decides how its paper looks. */
export const lineFrom = (draft: Draft, spot: Spot, at: number): Line =>
  ({ ...draft, photo: draft.form === 'photo' ? draft.photo : undefined, mind: draft.mind!, text: tidy(draft.text), topics: topicList(tidy(draft.text), KNOWN), id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`, spot, at });
