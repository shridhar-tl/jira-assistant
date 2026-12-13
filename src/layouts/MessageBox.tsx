import { memo, useEffect } from 'react';

import { recordRatingIssue } from '@/stores/rating-prompt-store';

import type MessageService from '@services/message-service';

import { showSnackbar } from '@components';


interface MessageBoxProps {
    $message: MessageService;
}

const MessageBox = memo(function MessageBox({ $message }: MessageBoxProps) {
    useEffect(() => {
        if (!$message) {
            return;
        }

        $message.onNewMessage(({ detail, summary, severity, life }) => {
            if (severity === 'error') {
                recordRatingIssue();
            }
            showSnackbar(detail, summary || '', {
                type: severity === 'warn' ? 'warning' : severity,
                timeout: life,
                showCloseButton: true,
            });
        });
    }, [$message]);

    return null;
});

export default MessageBox;
