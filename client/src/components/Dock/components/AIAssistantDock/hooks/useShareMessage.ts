/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

import {useCallback} from 'react';
import {useSnackbar} from 'notistack';
import {useLatestValue} from '../../../../../hooks/useLatestValue';
import {copyText} from '../../../../../utils/clipboard';
import {ChatEntry} from '../constants';
import {sharedConversation} from '../utils/chatShare';


/** The callback stays the same, so the messages' memo holds, and reads the chat as it is when clicked. */
export function useShareMessage (messages: ChatEntry[], isLoading: boolean) {
    const {enqueueSnackbar} = useSnackbar();
    const latest = useLatestValue({messages, isLoading, enqueueSnackbar});

    return useCallback((index: number) => {
        const {messages: entries, isLoading: busy, enqueueSnackbar: notify} = latest.current;

        copyText(sharedConversation(entries, index, busy))
            .then(() => notify('Conversation copied.', {variant: 'success'}))
            .catch(() => notify('Couldn\'t copy the conversation.', {variant: 'error'}));
    }, [latest]);
}
