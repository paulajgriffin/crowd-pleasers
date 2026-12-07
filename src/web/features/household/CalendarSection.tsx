/**
 * Design 6.7, Calendar: the household's calendar feed link (design section 5,
 * Calendar feed). Made on purpose, copied from a read-only field, and replaced
 * with "Make a new link" after a confirmation.
 */
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { errorMessage, queryKeys, useApi, useApiMutation } from '../../api';
import {
  Button,
  ButtonAnchor,
  ConfirmDialog,
  ErrorState,
  Loading,
  Row,
  Section,
  Stack,
  TextField,
} from '../../ui';

export function CalendarSection() {
  const api = useApi();
  const link = useQuery({ queryKey: queryKeys.calendar, queryFn: () => api.calendar.get() });
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const make = useApiMutation({
    mutationFn: () => api.calendar.newLink(),
    onSuccess: () => {
      setConfirming(false);
      setCopied(false);
    },
  });

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  const path = link.data?.path ?? null;
  const url = path ? `${window.location.origin}${path}` : null;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // No clipboard (an insecure address, say): select the field to copy by hand.
      const field = document.getElementById('calendar-link') as HTMLInputElement | null;
      field?.select();
    }
  };

  let body;
  if (link.isPending) body = <Loading />;
  else if (link.isError)
    body = <ErrorState message={errorMessage(link.error)} onRetry={() => link.refetch()} />;
  else if (!url)
    body = (
      <Stack gap={3}>
        <p className="cp-prose">
          See every planned day in Google Calendar, Apple Calendar or Outlook, beside the rest of
          your week: each day&rsquo;s note and dishes as an all-day event, with no alerts.
        </p>
        <div>
          <Button icon="calendar" busy={make.isPending} onClick={() => make.mutate()}>
            Make a calendar link
          </Button>
        </div>
        {make.isError && <ErrorState message={errorMessage(make.error)} />}
      </Stack>
    );
  else
    body = (
      <Stack gap={4}>
        <Stack gap={2}>
          <TextField
            id="calendar-link"
            label="Calendar link"
            readOnly
            value={url}
            onFocus={(e) => e.currentTarget.select()}
          />
          <p className="cp-muted">
            Anyone with this link can see the household&rsquo;s meals, so keep it to the household.
          </p>
        </Stack>
        <Row gap={2}>
          <Button icon={copied ? 'check' : 'link'} onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          <ButtonAnchor icon="calendar" href={url.replace(/^https?:/, 'webcal:')}>
            Add to Apple Calendar
          </ButtonAnchor>
          <Button variant="quiet" onClick={() => setConfirming(true)}>
            Make a new link
          </Button>
        </Row>
        <p className="cp-muted">
          In Google Calendar on a computer: Other calendars, +, From URL, then paste the link.
          Calendars check for changes on their own schedule; Google can take up to a day.
        </p>
      </Stack>
    );

  return (
    <Section title="Calendar">
      {body}
      <ConfirmDialog
        open={confirming}
        title="Make a new link?"
        message={
          <Stack gap={3}>
            <p>The current link will stop working.</p>
            <p>Anyone subscribed to it will need to subscribe again with the new link.</p>
            {make.isError && <ErrorState message={errorMessage(make.error)} />}
          </Stack>
        }
        confirmLabel="Make a new link"
        danger
        busy={make.isPending}
        onConfirm={() => make.mutate()}
        onCancel={() => {
          setConfirming(false);
          make.reset();
        }}
      />
    </Section>
  );
}
