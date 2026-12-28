/*
 * Copyright © 2021-2023 Technology Matters
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see https://www.gnu.org/licenses/.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Editor } from 'slate';
import { useSlateStatic } from 'slate-react';
import { Alert } from '@mui/material';

import { fragmentTextExcluding } from 'terraso-web-client/common/components/RichTextEditor/fragmentText';
import RichTextEditor from 'terraso-web-client/common/components/RichTextEditor/index';
import {
  InlineMediaCollection,
  InlineMediaToolbar,
} from 'terraso-web-client/storyMap/components/StoryMapForm/InlineMediaCollection';
import { collectInlineCollectionIds } from 'terraso-web-client/storyMap/storyMapInlineMedia';
import { GALLERY_ITEM_DRAG_TYPE } from 'terraso-web-client/storyMap/storyMapMediaUtils';

const isInlineMediaCollection = element => element?.type === 'media-collection';

const hasCollection = node =>
  isInlineMediaCollection(node) || node.children?.some(hasCollection);

const selectionContainsCollection = editor =>
  editor?.selection &&
  Editor.fragment(editor, editor.selection).some(hasCollection);

const copyTextWithoutCollections = (event, editor) => {
  if (!selectionContainsCollection(editor)) {
    return false;
  }

  const fragment = Editor.fragment(editor, editor.selection);
  const plainText = fragmentTextExcluding(
    fragment,
    isInlineMediaCollection,
    node => node.type === 'link'
  );
  event.preventDefault();
  event.clipboardData.setData('text/plain', plainText);
  return true;
};

const renderInlineMediaElement = (elementProps, chapter, onCollectionChange) =>
  isInlineMediaCollection(elementProps.element) ? (
    <InlineMediaCollection
      {...elementProps}
      chapter={chapter}
      onCollectionChange={onCollectionChange}
    />
  ) : null;

const CaptureEditor = ({ editorRef }) => {
  editorRef.current = useSlateStatic();
  return null;
};

// onCollectionChange is required when the chapter contains media collections;
// omitting it also disables insertion of new collections.
const EditableRichText = props => {
  const { t } = useTranslation();
  const [editorNotice, setEditorNotice] = useState('');
  const noticeTimeout = useRef(null);
  const clearNotice = useCallback(() => {
    clearTimeout(noticeTimeout.current);
    noticeTimeout.current = null;
    setEditorNotice('');
  }, []);
  const showNotice = useCallback(message => {
    clearTimeout(noticeTimeout.current);
    setEditorNotice(message);
    noticeTimeout.current = setTimeout(() => {
      noticeTimeout.current = null;
      setEditorNotice('');
    }, 6000);
  }, []);
  useEffect(() => () => clearTimeout(noticeTimeout.current), []);
  const editorRef = useRef(null);
  const {
    label,
    value,
    onChange,
    onBlur,
    placeholder,
    chapter,
    onCollectionChange,
  } = props;
  const editorValue = useMemo(() => {
    if (!Array.isArray(value)) {
      return value;
    }
    const normalized = isInlineMediaCollection(value[0])
      ? [{ type: 'paragraph', children: [{ text: '' }] }, ...value]
      : value;
    return isInlineMediaCollection(normalized.at(-1))
      ? [...normalized, { type: 'paragraph', children: [{ text: '' }] }]
      : normalized;
  }, [value]);
  const previousCollections = useRef(collectInlineCollectionIds(value));
  const deletedCollections = useRef(new Map());
  const onDescriptionChange = nextValue => {
    const previous = previousCollections.current;
    const nextCollections = collectInlineCollectionIds(nextValue);
    const removed = [...previous].filter(id => !nextCollections.has(id));
    const removedIds = new Set(removed);
    const removedWithMedia = new Set(
      (chapter?.mediaItems || [])
        .map(item => item.inlineCollectionId)
        .filter(id => id && removedIds.has(id))
    );
    removed.forEach(id =>
      deletedCollections.current.set(id, removedWithMedia.has(id))
    );
    const restored = [...nextCollections].some(
      id => !previous.has(id) && deletedCollections.current.get(id)
    );
    previousCollections.current = nextCollections;
    clearNotice();
    onChange(nextValue);
    if (restored) {
      showNotice(t('storyMap.inline_media_undo_empty'));
    }
  };

  const renderCustomElement = useCallback(
    elementProps =>
      renderInlineMediaElement(elementProps, chapter, onCollectionChange),
    [chapter, onCollectionChange]
  );

  const onCopy = (event, editor) => {
    if (copyTextWithoutCollections(event, editor)) {
      showNotice(t('storyMap.inline_media_copy_text_only'));
    }
  };
  const onCut = (event, editor) => {
    if (copyTextWithoutCollections(event, editor)) {
      showNotice(t('storyMap.inline_media_cut_blocked'));
    }
  };

  const onDragStartCapture = event => {
    const target = event.target;
    if (
      !target.closest('[data-slate-editor="true"]') ||
      target.closest('[contenteditable="false"]')
    ) {
      return;
    }
    if (selectionContainsCollection(editorRef.current)) {
      event.preventDefault();
      event.stopPropagation();
      showNotice(t('storyMap.inline_media_drag_blocked'));
    }
  };
  const onGalleryDragCapture = event => {
    const types = Array.from(event.dataTransfer?.types || []);
    if (!types.includes(GALLERY_ITEM_DRAG_TYPE)) {
      return;
    }
    if (event.target.closest?.('[data-gallery-media-collection]')) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.type === 'drop') {
      showNotice(t('storyMap.inline_media_gallery_drag_outside'));
    }
  };

  return (
    <div
      onDragStartCapture={onDragStartCapture}
      onDragOverCapture={onGalleryDragCapture}
      onDropCapture={onGalleryDragCapture}
    >
      <RichTextEditor
        addContainer
        containerSx={{ bgcolor: 'transparent', color: 'inherit' }}
        label={label}
        onBlur={onBlur}
        placeholder={placeholder}
        value={editorValue}
        onChange={onDescriptionChange}
        onCopy={onCopy}
        onCut={onCut}
        isCustomVoidElement={isInlineMediaCollection}
        renderCustomElement={renderCustomElement}
        customToolbar={
          <>
            <CaptureEditor editorRef={editorRef} />
            {onCollectionChange && <InlineMediaToolbar />}
          </>
        }
      />
      {editorNotice && (
        <Alert
          role="status"
          severity="info"
          onClose={clearNotice}
          sx={{
            bottom: 16,
            left: '50%',
            position: 'fixed',
            transform: 'translateX(-50%)',
            zIndex: theme => theme.zIndex.snackbar,
          }}
        >
          {editorNotice}
        </Alert>
      )}
    </div>
  );
};

export default EditableRichText;
