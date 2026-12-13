import { useCallback, useEffect } from 'react';

import { initRatingPrompt, markAsRated, neverAskRating, ratingTarget, remindLater, useRatingPrompt } from '@/stores/rating-prompt-store';

import { inject } from '@services';

import { Button, Card } from '@components';

export default function RatingPrompt() {
    const isVisible = useRatingPrompt((state) => state.isVisible);

    useEffect(() => {
        initRatingPrompt();
    }, []);

    const rateNow = useCallback(() => {
        const { $jaBrowserExtn } = inject('AppBrowserService');
        $jaBrowserExtn.openTab(ratingTarget.url);
        markAsRated();
    }, []);

    if (!isVisible) {
        return null;
    }

    return (
        <div className="fixed z-[1000] inset-x-3 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[360px]" data-testid="rating-prompt">
            <Card
                variant="elevated"
                title="Enjoying Jira Assistant?"
                headingLevel={3}
                actions={<Button layout="plain" size="sm" leftIcon={<i className="fa fa-times" />} onClick={remindLater} ariaLabel="Close" title="Close" />}
                footer={
                    <div className="flex flex-col gap-2 w-full">
                        <Button variant="primary" fullWidth leftIcon={<i className="fa fa-star" />} label={`Rate on ${ratingTarget.name}`} onClick={rateNow} />
                        <div className="flex justify-between">
                            <Button layout="plain" size="sm" label="Maybe later" onClick={remindLater} />
                            <Button layout="plain" size="sm" label="Don't ask again" onClick={neverAskRating} />
                        </div>
                    </div>
                }
            >
                <p className="m-0 text-sm text-(--text-secondary)">
                    A quick rating on the {ratingTarget.name} helps others discover it and keeps it improving.
                </p>
            </Card>
        </div>
    );
}
