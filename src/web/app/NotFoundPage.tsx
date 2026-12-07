import { ButtonLink, EmptyState } from '../ui';
import { paths } from './paths';

export function NotFoundPage() {
  return (
    <EmptyState
      icon="utensils"
      title="Nothing here"
      body="That page does not exist, or what it showed was removed."
      action={
        <ButtonLink to={paths.plan()} variant="primary">
          Back to the plan
        </ButtonLink>
      }
    />
  );
}
