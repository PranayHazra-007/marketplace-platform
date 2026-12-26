import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { UnsavedWarning } from '../../attributes/components/Common';
import { Fields, Page, Panel, Wait } from '../../customers/shared/UI';
import { publicSorts, type Settings as Stored } from '../shared/domain';
import { useReviewsConfig, useSend } from '../shared/service';
import { Go } from '../shared/UI';

type Key = keyof Stored;
const sections: { title: string; keys: Key[]; note: string }[] = [
  {
    title: 'General',
    keys: [
      'productReviews',
      'sellerRatings',
      'deliveryFeedback',
      'detailedRatings',
      'recommendations',
      'latency',
    ],
    note: 'The rating scale is one to five stars. Turning a feature off stops new submissions. Existing records stay.',
  },
  {
    title: 'Eligibility',
    keys: ['requireVerified', 'requireDelivered', 'windowDays', 'maxPerItem', 'allowEditing'],
    note: 'Verified purchase always comes from the order and delivery records. The window counts from the delivery date. A later return does not remove it.',
  },
  {
    title: 'Moderation',
    keys: [
      'manualModeration',
      'moderateUpdates',
      'requireReasons',
      'moderateMedia',
      'escalationDays',
      'policy',
    ],
    note: 'Without manual moderation, new reviews are approved and published. The star rating never decides. With moderated updates, the approved version stays public while an edit waits.',
  },
  {
    title: 'Media',
    keys: ['images', 'videos', 'fileTypes', 'maxImages', 'maxFileMb', 'maxVideoSeconds'],
    note: 'Allowed types: image/jpeg, image/png, image/webp, video/mp4, video/webm. At most one video per review.',
  },
  {
    title: 'Replies',
    keys: ['sellerReplies', 'adminReplies', 'moderateSellerReplies', 'allowReplyEditing'],
    note: 'A reply never changes a rating. Replies with contact details or requests to remove a review are refused.',
  },
  {
    title: 'Rating display',
    keys: [
      'precision',
      'showVerified',
      'showDistribution',
      'showHelpful',
      'showVariant',
      'blockOwnVotes',
    ],
    note: 'Precision is the number of decimals of a displayed average. The raw average is kept.',
  },
  {
    title: 'Review rewards (optional)',
    keys: ['rewards', 'rewardPoints'],
    note: 'A reward is loyalty points for an approved and published review. It does not depend on the rating, is paid once per review, and the review is disclosed as incentivized. Nothing is paid in money.',
  },
];
export default function Settings() {
  const q = useReviewsConfig();
  const [draft, set] = useState<Stored>();
  const committed = useRef(false);
  const send = useSend();
  if (!q.data) return <Wait query={q} />;
  const value = draft ?? q.data.settings;
  return (
    <Page
      title="Review settings"
      description="Simulation settings kept in this browser."
      actions={<Go to="moderation">Moderation queue</Go>}
    >
      <UnsavedWarning dirty={!!draft} pending={send.isPending} committed={committed} />
      {sections.map(({ title, keys, note }) => (
        <Panel key={title} title={title}>
          <Fields
            data={value}
            set={(d) => set(d as Stored)}
            keys={keys as (keyof Stored & string)[]}
          />
          {title === 'Rating display' && (
            <label>
              Default public sort order
              <select
                value={value.defaultSort}
                onChange={(e) =>
                  set({ ...value, defaultSort: e.target.value as Stored['defaultSort'] })
                }
              >
                {publicSorts.map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </label>
          )}
          <p>{note}</p>
        </Panel>
      ))}
      {send.error && <p role="alert">{send.error.message}</p>}
      <div className="cu-line">
        <Button permission="reviews.manage"
          disabled={!draft || send.isPending}
          onClick={() =>
            send.mutate(
              { action: 'settings', data: { ...draft } },
              { onSuccess: () => set(undefined) },
            )
          }
        >
          Save settings
        </Button>
        {draft && (
          <Button variant="outline" onClick={() => set(undefined)}>
            Discard changes
          </Button>
        )}
      </div>
    </Page>
  );
}
