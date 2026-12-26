// The page of examples, for everybody who does not walk through the village.
import { proposalNotes, PROPOSALS, outside } from '../propose';
import { changes } from './list';

document.getElementById('changes')!.append(...changes('h2'));
document.getElementById('propose')!.append(...proposalNotes(outside('정부혁신 국민제안 열기', PROPOSALS)));
