/*
 * Copyright © 2026 Technology Matters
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

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Editor, Path, Range, Text, Transforms } from 'slate';
import {
  ReactEditor,
  useSelected,
  useSlate,
  useSlateStatic,
} from 'slate-react';
import { v4 as uuidv4 } from 'uuid';
import CollectionsIcon from '@mui/icons-material/Collections';
import { Button, Tooltip } from '@mui/material';

import ConfirmationDialog from 'terraso-web-client/common/components/ConfirmationDialog';
import EditableMedia from 'terraso-web-client/storyMap/components/StoryMapForm/EditableMedia';
import { inlineCollectionItems } from 'terraso-web-client/storyMap/storyMapInlineMedia';
import { MAX_CHAPTER_MEDIA_ITEMS } from 'terraso-web-client/storyMap/storyMapMediaUtils';

const selectionIncludesCollection = editor => {
  const { selection } = editor;
  if (!selection || !Range.isExpanded(selection)) {
    return false;
  }
  return Boolean(
    Editor.nodes(editor, {
      at: selection,
      match: node => node.type === 'media-collection',
      voids: true,
    }).next().value
  );
};

const isSelectionInList = editor => {
  if (!editor.selection) {
    return false;
  }
  const [listEntry] = Editor.nodes(editor, {
    at: editor.selection,
    match: node =>
      ['bulleted-list', 'list-item', 'numbered-list'].includes(node.type),
  });
  return Boolean(listEntry);
};

export const InlineMediaToolbar = () => {
  const { t } = useTranslation();
  const editor = useSlate();
  const label = t('storyMap.inline_media_insert');
  const inList = isSelectionInList(editor);

  const pending = useRef(null);
  const bypass = useRef(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const requestDeletion = (selection, execute) => {
      pending.current = {
        selection: JSON.parse(JSON.stringify(selection)),
        document: JSON.stringify(editor.children),
        execute: () => {
          bypass.current = true;
          try {
            execute();
          } finally {
            bypass.current = false;
          }
        },
      };
      setStale(false);
      setDialogOpen(true);
    };
    const guardDeletion =
      (original, direction) =>
      (...args) => {
        if (bypass.current) {
          return original(...args);
        }
        if (pending.current) {
          return;
        }
        const selection = editor.selection;
        if (!selection) {
          return original(...args);
        }
        if (Range.isExpanded(selection)) {
          if (selectionIncludesCollection(editor)) {
            requestDeletion(selection, () => original(...args));
          } else {
            original(...args);
          }
          return;
        }
        const selected = Editor.void(editor, { at: selection });
        const adjacent =
          !selected &&
          (direction === 'backward'
            ? Editor.before(editor, selection, { voids: true })
            : Editor.after(editor, selection, { voids: true }));
        const target =
          selected || (adjacent && Editor.void(editor, { at: adjacent }));
        if (target?.[0].type !== 'media-collection') {
          return original(...args);
        }
        requestDeletion(selection, () => original(...args));
      };
    const guardSelectionReplacement =
      original =>
      (...args) => {
        if (bypass.current) {
          return original(...args);
        }
        if (pending.current) {
          return;
        }
        if (!selectionIncludesCollection(editor)) {
          return original(...args);
        }
        requestDeletion(editor.selection, () => original(...args));
      };
    const wrappers = [
      ['deleteBackward', guardDeletion(editor.deleteBackward, 'backward')],
      ['deleteForward', guardDeletion(editor.deleteForward, 'forward')],
      ['deleteFragment', guardSelectionReplacement(editor.deleteFragment)],
      ['insertText', guardSelectionReplacement(editor.insertText)],
      ['insertData', guardSelectionReplacement(editor.insertData)],
    ].map(([name, wrapped]) => {
      const original = editor[name];
      editor[name] = wrapped;
      return [name, original, wrapped];
    });
    return () => {
      pending.current = null;
      wrappers.forEach(([name, original, wrapped]) => {
        if (editor[name] === wrapped) {
          editor[name] = original;
        }
      });
    };
  }, [editor]);

  const closeDialog = confirmed => {
    const request = pending.current;
    pending.current = null;
    setDialogOpen(false);
    if (!confirmed || !request) {
      return;
    }
    if (
      !editor.selection ||
      !Range.equals(editor.selection, request.selection) ||
      JSON.stringify(editor.children) !== request.document
    ) {
      setStale(true);
      return;
    }
    request.execute();
  };

  const insertCollection = () => {
    if (inList) {
      return;
    }
    if (!editor.selection) {
      Transforms.select(editor, Editor.end(editor, []));
    }
    const collectionId = uuidv4();
    const collection = {
      type: 'media-collection',
      collectionId,
      presentation: 'carousel',
      children: [{ text: '' }],
    };
    const emptyParagraph =
      Range.isCollapsed(editor.selection) &&
      Editor.above(editor, {
        match: node =>
          node.type === 'paragraph' &&
          node.children.every(child => Text.isText(child) && child.text === ''),
      });
    let preservedParagraphPath;
    if (emptyParagraph) {
      const [, path] = emptyParagraph;
      const previousPath = Path.hasPrevious(path) && Path.previous(path);
      const previous =
        previousPath && Editor.hasPath(editor, previousPath)
          ? Editor.node(editor, previousPath)[0]
          : null;
      if (
        previous?.type === 'media-collection' &&
        Editor.isVoid(editor, previous)
      ) {
        preservedParagraphPath = path;
        Transforms.insertNodes(editor, collection, { at: Path.next(path) });
      } else {
        Editor.withoutNormalizing(editor, () => {
          Transforms.insertNodes(editor, collection, { at: path });
          Transforms.removeNodes(editor, { at: Path.next(path) });
        });
      }
    } else {
      Transforms.insertNodes(editor, collection);
    }
    let [, collectionPath] = Editor.nodes(editor, {
      at: [],
      match: node => node.collectionId === collectionId,
    }).next().value;
    const previousPath =
      Path.hasPrevious(collectionPath) && Path.previous(collectionPath);
    const previous =
      previousPath && Editor.hasPath(editor, previousPath)
        ? Editor.node(editor, previousPath)[0]
        : null;
    if (!previous || Editor.isVoid(editor, previous)) {
      Transforms.insertNodes(
        editor,
        { type: 'paragraph', children: [{ text: '' }] },
        { at: collectionPath }
      );
      collectionPath = Path.next(collectionPath);
    }
    const nextPath = Path.next(collectionPath);
    if (
      !Editor.hasPath(editor, nextPath) ||
      Editor.isVoid(editor, Editor.node(editor, nextPath)[0])
    ) {
      Transforms.insertNodes(
        editor,
        { type: 'paragraph', children: [{ text: '' }] },
        { at: nextPath }
      );
    }
    Transforms.select(
      editor,
      Editor.start(editor, preservedParagraphPath || nextPath)
    );
    ReactEditor.focus(editor);
  };

  return (
    <>
      <Tooltip
        title={inList ? t('storyMap.inline_media_insert_inside_list') : label}
      >
        <Button
          aria-label={label}
          disabled={inList}
          onMouseDown={event => event.preventDefault()}
          onClick={insertCollection}
        >
          <CollectionsIcon />
        </Button>
      </Tooltip>
      <ConfirmationDialog
        open={dialogOpen}
        title={t('storyMap.inline_media_delete_confirm_title')}
        message={t('storyMap.inline_media_delete_confirm_message')}
        confirmButtonLabel={t('storyMap.inline_media_delete')}
        confirmButtonDestructive
        onCancel={() => closeDialog(false)}
        onConfirm={() => closeDialog(true)}
      />
      {stale && (
        <span role="status">{t('storyMap.inline_media_delete_stale')}</span>
      )}
    </>
  );
};

export const InlineMediaCollection = ({
  attributes,
  children,
  element,
  chapter,
  onCollectionChange,
}) => {
  const { t } = useTranslation();
  const editor = useSlateStatic();
  const selected = useSelected();
  const currentElement = useRef(element);
  const active = useRef(true);
  currentElement.current = element;
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const currentPath = () => {
    if (!active.current) {
      return null;
    }
    try {
      return ReactEditor.findPath(editor, currentElement.current);
    } catch {
      return null;
    }
  };

  return (
    <div
      {...attributes}
      data-story-map-media-collection
      style={selected ? { outline: '2px solid #1976d2' } : undefined}
    >
      <div contentEditable={false}>
        <EditableMedia
          collectionAction={compact => (
            <Button
              size={compact ? 'small' : 'medium'}
              variant="outlined"
              onClick={() => setDeleteDialogOpen(true)}
            >
              {t('storyMap.inline_media_delete')}
            </Button>
          )}
          limitMessage={t('storyMap.inline_media_limit_reached')}
          maxItems={MAX_CHAPTER_MEDIA_ITEMS}
          value={inlineCollectionItems(chapter, element.collectionId)}
          onChange={items => {
            if (currentPath()) {
              onCollectionChange(element.collectionId, items);
            }
          }}
          presentation={element.presentation || 'carousel'}
          onPresentationChange={presentation => {
            const path = currentPath();
            if (path) {
              Transforms.setNodes(editor, { presentation }, { at: path });
            }
          }}
        />
        <ConfirmationDialog
          open={deleteDialogOpen}
          title={t('storyMap.inline_media_delete_confirm_title')}
          message={t('storyMap.inline_media_delete_confirm_message')}
          confirmButtonLabel={t('storyMap.inline_media_delete')}
          confirmButtonDestructive
          onCancel={() => setDeleteDialogOpen(false)}
          onConfirm={() => {
            setDeleteDialogOpen(false);
            const path = currentPath();
            if (path) {
              Transforms.removeNodes(editor, { at: path });
            }
          }}
        />
      </div>
      {children}
    </div>
  );
};
