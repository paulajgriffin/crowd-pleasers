/**
 * The http Api: the same interface as the fake, talking to the real server.
 * One file per area; Phase 2 agents each fill in their own (see the plan).
 */
import type { Bootstrap } from '../../../shared/types';
import type { Api } from '../types';
import { calendar } from './calendar';
import { request } from './client';
import { cooks } from './cooks';
import { days } from './days';
import { dishes } from './dishes';
import { feedback } from './feedback';
import { groceries } from './groceries';
import { ideas } from './ideas';
import { internal } from './internal';
import { linkPreview } from './linkPreview';
import { people } from './people';
import { photos } from './photos';
import { plan } from './plan';
import { stillToRate } from './stillToRate';
import { suggestions } from './suggestions';
import { tags } from './tags';
import { usage } from './usage';

export function createHttpApi(): Api {
  return {
    bootstrap: () => request<Bootstrap>('GET', '/bootstrap'),
    people,
    dishes,
    tags,
    linkPreview,
    plan,
    cooks,
    days,
    feedback,
    photos,
    ideas,
    suggestions,
    stillToRate,
    internal,
    groceries,
    calendar,
    usage,
  };
}
