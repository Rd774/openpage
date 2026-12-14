import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ActivityIndicator,
  StatusBar,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  AppState,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeepAwake } from 'expo-keep-awake';

import { READER_THEMES, ACCENT_COLOR, ACCENT_TEXT_COLOR, useAppTheme } from '../../components/ThemeContext';
import { useReaderStore } from '../../store/useReaderStore';
import {
  getAnnotationsForBook,
  addAnnotation,
  updateAnnotation,
  deleteAnnotation,
} from '../../services/annotationStorage';
import { playPageTurnSound, unloadPageTurnSound } from '../../services/audioService';
import { updateBookThumbnail } from '../../services/libraryStorage';
import { loadDynamicBookChapters, parseEpubFromBase64, parseTextContent, isPdfDocument } from '../../services/bookParser';
import {
  SHAPES,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
  FONTS,
  formatQuietDate,
} from '../../constants/theme';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─── Lightweight Page-by-Page PDF Viewer HTML Generator ───────────────────────
function buildPdfViewerHtml({ fileUri, themeObj, title, initialPage = 1, annotations = [], bottomInset = 0 }) {
  const safeInitialPage = Math.max(1, parseInt(initialPage, 10) || 1);
  const safeTitle = (title || 'PDF Document').replace(/"/g, '&quot;');
  const annotationsJson = JSON.stringify(annotations || []);
  const safeBottom = Math.max(38, Math.max(bottomInset || 0, 16) + 38);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=4.0, user-scalable=yes">
  <title>${safeTitle}</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-user-select: text !important;
      user-select: text !important;
      -webkit-touch-callout: default !important;
    }
    html, body {
      background-color: ${themeObj.background};
      color: ${themeObj.text};
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      width: 100%;
      height: 100%;
      overflow-x: hidden;
      -webkit-text-size-adjust: 100%;
    }
    #pdf-wrapper {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: calc(100vh - 140px);
      padding: 20px 0 ${safeBottom + 70}px 0;
      width: 100%;
    }
    /* Elevated 96% viewport card with rich drop shadow */
    .page-container {
      position: relative;
      background: #FFFFFF;
      box-shadow: 0 10px 32px rgba(0,0,0,0.45), 0 2px 8px rgba(0,0,0,0.2);
      border-radius: 8px;
      overflow: hidden;
      margin: 0 auto 20px auto;
      width: 96vw;
      max-width: 96%;
    }
    canvas {
      display: block;
      width: 100%;
      height: auto;
    }
    /* ── Text layer: sits exactly over the canvas, pointer events on ── */
    .textLayer {
      position: absolute !important;
      top: 0 !important;
      left: 0 !important;
      right: 0;
      bottom: 0;
      overflow: hidden;
      line-height: 1.0;
      pointer-events: auto !important;
      /* width/height set from JS to match canvas CSS dimensions */
    }
    .textLayer span,
    .textLayer br {
      color: transparent !important;
      position: absolute;
      white-space: pre;
      cursor: text;
      transform-origin: 0% 0%;
      -webkit-user-select: text !important;
      user-select: text !important;
    }
    /* Blue native selection handles on long-press */
    .textLayer span::selection,
    .textLayer span::-moz-selection {
      background: rgba(180, 213, 254, 0.5) !important;
      color: transparent !important;
    }
    ::selection      { background: rgba(180, 213, 254, 0.5) !important; mix-blend-mode: multiply !important; }
    ::-moz-selection { background: rgba(180, 213, 254, 0.5) !important; mix-blend-mode: multiply !important; }
    /* PDF text-layer highlighted spans (transparent so no permanent yellow stripe) */
    .highlight {
      background-color: transparent !important;
      border-bottom: none !important;
      border-radius: 3px !important;
      cursor: pointer;
    }
    @keyframes bluePulseOverlay {
      0%   { opacity: 0; }
      10%  { opacity: 1; }
      30%  { opacity: 0.3; }
      50%  { opacity: 1; }
      70%  { opacity: 0.3; }
      85%  { opacity: 0.9; }
      100% { opacity: 0; }
    }
    .blue-flash-overlay {
      position: absolute;
      background-color: rgba(37, 99, 235, 0.35);
      border-radius: 3px;
      pointer-events: none;
      z-index: 9999;
      animation: bluePulseOverlay 3s ease-in-out forwards;
    }
    #loading-view {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 80px 20px;
      color: ${themeObj.secondaryText};
      font-size: 14px;
      gap: 14px;
    }
    .spinner {
      width: 32px;
      height: 32px;
      border: 3px solid rgba(255,255,255,0.2);
      border-top-color: #3B7A57;
      border-radius: 50%;
      animation: spin 0.8s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
    
    #pdf-bar {
      position: fixed;
      bottom: ${safeBottom}px;
      bottom: max(${safeBottom}px, calc(38px + env(safe-area-inset-bottom, 0px)));
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      background: rgba(26, 26, 34, 0.94);
      backdrop-filter: blur(10px);
      padding: 8px 16px;
      border-radius: 24px;
      border: 1px solid rgba(255,255,255,0.14);
      box-shadow: 0 6px 24px rgba(0,0,0,0.5);
      z-index: 999;
      color: #FFFFFF;
    }
    .bar-btn {
      background: rgba(255,255,255,0.12);
      border: none;
      color: #FFFFFF;
      width: 32px;
      height: 32px;
      border-radius: 16px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }
    .bar-btn:active { background: #3B7A57; }
    #page-status {
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
      min-width: 80px;
      text-align: center;
      cursor: pointer;
      padding: 4px 6px;
      border-radius: 6px;
    }
  </style>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
</head>
<body>
  <div id="pdf-wrapper">
    <div id="loading-view">
      <div class="spinner"></div>
      <div id="status-text">Streaming PDF document...</div>
    </div>
    <div id="pages-container"></div>
  </div>

  <div id="pdf-bar">
    <button class="bar-btn" id="prev-page" title="Previous Page">◀</button>
    <button class="bar-btn" id="zoom-out" title="Zoom Out">−</button>
    <div id="page-status-wrap" style="display:flex;align-items:center;justify-content:center;min-width:96px;">
      <span id="page-status" title="Tap to enter page number">Page 1 of 1</span>
      <form id="page-jump-form" style="display:none;align-items:center;gap:4px;margin:0;padding:0;">
        <input id="page-jump-input" type="number" min="1" inputmode="numeric" pattern="[0-9]*" style="width:52px;height:26px;border-radius:4px;border:1px solid #7FB5A0;background:#26231F;color:#FFFFFF;text-align:center;font-size:13px;font-weight:700;padding:0;outline:none;" />
        <span id="page-jump-total" style="font-size:11px;color:#AAA;">/ 1</span>
        <button id="page-jump-go" type="submit" style="background:#2F5D50;color:#FFFFFF;border:none;border-radius:4px;font-size:11px;font-weight:700;padding:4px 8px;cursor:pointer;">Go</button>
      </form>
    </div>
    <button class="bar-btn" id="zoom-in" title="Zoom In">+</button>
    <button class="bar-btn" id="next-page" title="Next Page">▶</button>
  </div>

  <script>
    (function() {
      var fileUrl = "${fileUri}";
      var pdfDoc = null;
      var currentPage = ${safeInitialPage};
      var totalPages = 1;
      var currentScale = 1.0;
      var isRendering = false;
      var pagePending = null;
      var thumbnailCaptured = false;
      var pdfAnnotations = ${annotationsJson};

      function applyPageHighlights(pageNum, container) {
        if (!pdfAnnotations || !pdfAnnotations.length || !container) return;
        var pageAnns = pdfAnnotations.filter(function(a) {
          var p = a.page !== undefined ? a.page : a.chapterIndex;
          return Number(p) === Number(pageNum);
        });

        pageAnns.forEach(function(ann) {
          if (!ann.text && !ann.coords) return;
          var safeId = String(ann.id);
          var matched = false;

          if (ann.text) {
            var targetText = ann.text.trim();
            // 1. Single text node match
            var walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null, false);
            var node;
            while ((node = walker.nextNode())) {
              var idx = node.nodeValue.indexOf(targetText);
              if (idx !== -1) {
                var before = node.nodeValue.substring(0, idx);
                var match  = node.nodeValue.substring(idx, idx + targetText.length);
                var after  = node.nodeValue.substring(idx + targetText.length);

                var span = document.createElement('span');
                span.className = 'highlight';
                span.setAttribute('data-ann-id', safeId);
                span.setAttribute('data-highlight-id', safeId);
                span.style.cursor = 'pointer';
                span.textContent = match;

                span.addEventListener('click', function(e) {
                  e.stopPropagation();
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'SHOW_ANNOTATION',
                    annotationId: ann.id,
                    text: ann.text,
                    note: ann.note || '',
                  }));
                });

                var frag = document.createDocumentFragment();
                if (before) frag.appendChild(document.createTextNode(before));
                frag.appendChild(span);
                if (after) frag.appendChild(document.createTextNode(after));
                node.parentNode.replaceChild(frag, node);
                matched = true;
                break;
              }
            }

            // 2. Multi-span match across PDF.js textLayer spans covering every word from first to last
            if (!matched) {
              var spans = Array.prototype.slice.call(container.querySelectorAll('span'));
              var leafSpans = spans.filter(function(s) { return !s.querySelector('span'); });
              if (leafSpans.length === 0) leafSpans = spans;

              var charStream = [];
              leafSpans.forEach(function(s) {
                var text = s.textContent || '';
                for (var i = 0; i < text.length; i++) {
                  charStream.push({ char: text[i], span: s, offset: i });
                }
                if (text.length > 0 && !/\s$/.test(text)) {
                  charStream.push({ char: ' ', span: s, offset: text.length });
                }
              });

              var collapsedStream = '';
              var streamMap = [];
              for (var i = 0; i < charStream.length; i++) {
                var c = charStream[i].char;
                if (/[\s\u00A0\u200B\u200E\u200F\u00AD]/.test(c)) {
                  c = ' ';
                } else if (c === '\u2018' || c === '\u2019') {
                  c = "'";
                } else if (c === '\u201C' || c === '\u201D') {
                  c = '"';
                }

                if (c === ' ') {
                  if (collapsedStream.length > 0 && collapsedStream[collapsedStream.length - 1] !== ' ') {
                    collapsedStream += ' ';
                    streamMap.push(i);
                  }
                } else {
                  collapsedStream += c;
                  streamMap.push(i);
                }
              }

              function normStr(str) {
                return (str || '')
                  .replace(/[\u2018\u2019]/g, "'")
                  .replace(/[\u201C\u201D]/g, '"')
                  .replace(/[\s\u00A0\u200B\u200E\u200F\u00AD]+/g, ' ')
                  .trim();
              }

              var cleanTarget = normStr(targetText);
              var matchIdx = collapsedStream.indexOf(cleanTarget);
              var endStreamIdx = -1;

              if (matchIdx !== -1) {
                endStreamIdx = matchIdx + cleanTarget.length - 1;
              } else {
                // Phrase fallback: match from the first words to the last words (zero truncation)
                var words = cleanTarget.split(' ').filter(Boolean);
                if (words.length >= 2) {
                  var headPhrase = words.slice(0, Math.min(3, words.length)).join(' ');
                  var tailPhrase = words.slice(-Math.min(3, words.length)).join(' ');
                  var hIdx = collapsedStream.indexOf(headPhrase);
                  var tIdx = collapsedStream.lastIndexOf(tailPhrase);
                  if (hIdx !== -1 && tIdx !== -1 && tIdx >= hIdx) {
                    matchIdx = hIdx;
                    endStreamIdx = tIdx + tailPhrase.length - 1;
                  }
                }
              }

              if (matchIdx !== -1 && endStreamIdx !== -1 && endStreamIdx < streamMap.length) {
                var startCharIdx = streamMap[matchIdx];
                var endCharIdx = streamMap[endStreamIdx];
                var touchedSpans = new Map();

                for (var ci = startCharIdx; ci <= endCharIdx; ci++) {
                  var info = charStream[ci];
                  if (!info || !info.span) continue;
                  if (!touchedSpans.has(info.span)) {
                    touchedSpans.set(info.span, { minOffset: info.offset, maxOffset: info.offset });
                  } else {
                    var entry = touchedSpans.get(info.span);
                    if (info.offset < entry.minOffset) entry.minOffset = info.offset;
                    if (info.offset > entry.maxOffset) entry.maxOffset = info.offset;
                  }
                }

                touchedSpans.forEach(function(entry, s) {
                  var sText = s.textContent || '';
                  var localStart = Math.min(entry.minOffset, sText.length);
                  var localEnd = Math.min(sText.length, entry.maxOffset + 1);
                  if (localStart >= localEnd) return;

                  if (localStart > 0 || localEnd < sText.length) {
                    var before = sText.substring(0, localStart);
                    var matchPart = sText.substring(localStart, localEnd);
                    var after = sText.substring(localEnd);
                    var hSpan = document.createElement('span');
                    hSpan.className = 'highlight';
                    hSpan.setAttribute('data-ann-id', safeId);
                    hSpan.setAttribute('data-highlight-id', safeId);
                    hSpan.style.cursor = 'pointer';
                    hSpan.textContent = matchPart;
                    hSpan.addEventListener('click', function(e) {
                      e.stopPropagation();
                      window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'SHOW_ANNOTATION',
                        annotationId: ann.id,
                        text: ann.text,
                        note: ann.note || '',
                      }));
                    });

                    var frag = document.createDocumentFragment();
                    if (before) frag.appendChild(document.createTextNode(before));
                    frag.appendChild(hSpan);
                    if (after) frag.appendChild(document.createTextNode(after));
                    s.textContent = '';
                    s.appendChild(frag);
                  } else {
                    s.classList.add('highlight');
                    s.setAttribute('data-ann-id', safeId);
                    s.setAttribute('data-highlight-id', safeId);
                    s.style.cursor = 'pointer';
                    s.addEventListener('click', function(e) {
                      e.stopPropagation();
                      window.ReactNativeWebView.postMessage(JSON.stringify({
                        type: 'SHOW_ANNOTATION',
                        annotationId: ann.id,
                        text: ann.text,
                        note: ann.note || '',
                      }));
                    });
                  }
                  matched = true;
                });
              }
            }
          }

          // 3. Fallback coordinate box if text node did not match
          if (!matched && ann.coords && (ann.coords.y || ann.coords.top)) {
            var box = document.createElement('div');
            box.className = 'highlight';
            box.setAttribute('data-ann-id', safeId);
            box.setAttribute('data-highlight-id', safeId);
            box.style.position = 'absolute';
            var cY = ann.coords.top || ann.coords.y || 0;
            var cX = ann.coords.left !== undefined ? ann.coords.left : ((ann.coords.x || 0) - (ann.coords.width || 120) / 2);
            box.style.top = Math.max(0, cY) + 'px';
            box.style.left = Math.max(0, cX) + 'px';
            box.style.width = Math.min(window.innerWidth || 360, Math.max(30, ann.coords.width || 120)) + 'px';
            box.style.height = Math.max(16, ann.coords.height || 24) + 'px';
            box.style.backgroundColor = 'transparent';
            box.style.borderBottom = 'none';
            box.style.pointerEvents = 'auto';
            box.style.cursor = 'pointer';
            container.appendChild(box);
          }
        });
      }

      window.__applyHighlight = function(ann) {
        pdfAnnotations.push(ann);
        var curLayer = pagesContainer.querySelector('.textLayer');
        if (curLayer) applyPageHighlights(currentPage, curLayer);
      };

      window.__flashHighlight = function(id) {
        if (!id) return;
        var safeId = String(id);
        window.__pendingFlashId = safeId;

        // Remove any existing flash overlays
        var old = document.querySelectorAll('.blue-flash-overlay');
        for (var r = 0; r < old.length; r++) old[r].parentNode.removeChild(old[r]);

        function findAndFlash(attempts) {
          var targets = document.querySelectorAll('[data-highlight-id="' + safeId + '"], [data-ann-id="' + safeId + '"]');
          if (!targets || targets.length === 0) {
            var all = document.querySelectorAll('.highlight');
            for (var i = 0; i < all.length; i++) {
              if (String(all[i].getAttribute('data-highlight-id')) === safeId ||
                  String(all[i].getAttribute('data-ann-id')) === safeId) {
                targets = [all[i]];
                break;
              }
            }
          }
          if (targets && targets.length > 0) {
            targets[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
            var overlays = [];
            // Find the positioned ancestor (.page-container or .textLayer) for overlay positioning
            var refParent = targets[0].closest('.page-container') || targets[0].closest('.textLayer') || targets[0].parentNode;
            var parentRect = refParent.getBoundingClientRect();

            for (var t = 0; t < targets.length; t++) {
              var rects;
              try {
                var range = document.createRange();
                range.selectNodeContents(targets[t]);
                rects = range.getClientRects();
              } catch(e) {
                rects = [targets[t].getBoundingClientRect()];
              }
              if (!rects || rects.length === 0) {
                rects = [targets[t].getBoundingClientRect()];
              }
              for (var ri = 0; ri < rects.length; ri++) {
                var cr = rects[ri];
                if (cr.width < 1 || cr.height < 1) continue;
                var div = document.createElement('div');
                div.className = 'blue-flash-overlay';
                div.style.top = (cr.top - parentRect.top + refParent.scrollTop) + 'px';
                div.style.left = (cr.left - parentRect.left + refParent.scrollLeft) + 'px';
                div.style.width = cr.width + 'px';
                div.style.height = cr.height + 'px';
                refParent.appendChild(div);
                overlays.push(div);
              }
            }
            setTimeout(function() {
              for (var o = 0; o < overlays.length; o++) {
                try { overlays[o].parentNode.removeChild(overlays[o]); } catch(e) {}
              }
              window.__pendingFlashId = null;
            }, 3200);
          } else if (attempts > 0) {
            setTimeout(function() { findAndFlash(attempts - 1); }, 150);
          }
        }
        findAndFlash(12);
      };

      var loadingView = document.getElementById('loading-view');
      var pagesContainer = document.getElementById('pages-container');
      var pageStatus = document.getElementById('page-status');
      var pageStatusWrap = document.getElementById('page-status-wrap');
      var pageJumpForm = document.getElementById('page-jump-form');
      var pageJumpInput = document.getElementById('page-jump-input');
      var pageJumpTotal = document.getElementById('page-jump-total');

      function updateStatus() {
        pageStatus.textContent = 'Page ' + currentPage + ' of ' + totalPages;
        if (pageJumpTotal) pageJumpTotal.textContent = '/ ' + totalPages;
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'PDF_PAGE',
            page: currentPage,
            totalPages: totalPages,
            progress: Math.round((currentPage / totalPages) * 100)
          }));
        }
      }

      function renderPage(num) {
        if (!pdfDoc) return;
        isRendering = true;
        pagesContainer.innerHTML = '';

        var wrapper = document.createElement('div');
        wrapper.className = 'page-container';

        var canvas = document.createElement('canvas');
        wrapper.appendChild(canvas);
        pagesContainer.appendChild(wrapper);

        pdfDoc.getPage(num).then(function(page) {
          var unscaledViewport = page.getViewport({ scale: 1.0 });
          var screenWidth = window.innerWidth || 360;
          var targetWidth = screenWidth * 0.96;
          // Scale to fill 96% card width with 35% larger text base scaling for readability
          var baseScale = (targetWidth / unscaledViewport.width) * 1.35;
          var effectiveScale = baseScale * currentScale;
          var viewport = page.getViewport({ scale: effectiveScale });
          var outputScale = Math.max(window.devicePixelRatio || 1.5, 2.0);

          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = "100%";
          canvas.style.height = "auto";

          var transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null;
          var renderContext = {
            canvasContext: canvas.getContext('2d'),
            transform: transform,
            viewport: viewport
          };

          var renderTask = page.render(renderContext);
          renderTask.promise.then(function() {
            isRendering = false;

            // ── Extract page 1 thumbnail once the canvas is painted ─────────
            if (num === 1 && !thumbnailCaptured) {
              thumbnailCaptured = true;
              try {
                var thumb = canvas.toDataURL('image/jpeg', 0.65);
                window.ReactNativeWebView.postMessage(JSON.stringify({
                  type: 'THUMBNAIL_CAPTURED',
                  thumbnail: thumb
                }));
              } catch(e) {}
            }

            // ── Render interactive text layer over the canvas ────────────────
            page.getTextContent().then(function(textContent) {
              // Extract exact plain text and word count for this specific page
              try {
                var pagePlainText = textContent.items.map(function(item) { return item.str || ''; }).join(' ');
                var words = pagePlainText.trim().split(/\s+/).filter(Boolean);
                var pageWordCount = words.length;
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'PAGE_TEXT_EXTRACTED',
                    page: num,
                    wordCount: pageWordCount
                  }));
                }
              } catch(e) {}

              // Remove any pre-existing text layer for this page
              var oldLayer = wrapper.querySelector('.textLayer');
              if (oldLayer) oldLayer.parentNode.removeChild(oldLayer);

              var textLayerDiv = document.createElement('div');
              textLayerDiv.className = 'textLayer';

              // Size the div to exactly match the canvas's CSS dimensions
              var canvasRect = canvas.getBoundingClientRect();
              textLayerDiv.style.width  = canvas.offsetWidth  + 'px';
              textLayerDiv.style.height = canvas.offsetHeight + 'px';

              wrapper.appendChild(textLayerDiv);

              var textLayerTask = pdfjsLib.renderTextLayer({
                textContent:   textContent,
                container:     textLayerDiv,
                viewport:      viewport,
                textDivs:      [],
                enhanceTextSelection: true,
              });
              if (textLayerTask && textLayerTask.promise) {
                textLayerTask.promise.then(function() {
                  applyPageHighlights(num, textLayerDiv);
                  if (window.__pendingFlashId) {
                    window.__flashHighlight(window.__pendingFlashId);
                  }
                  if (window.ReactNativeWebView) {
                    window.ReactNativeWebView.postMessage(JSON.stringify({
                      type: 'PAGE_RENDERED',
                      page: num
                    }));
                  }
                });
              } else {
                applyPageHighlights(num, textLayerDiv);
                if (window.__pendingFlashId) {
                  window.__flashHighlight(window.__pendingFlashId);
                }
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({
                    type: 'PAGE_RENDERED',
                    page: num
                  }));
                }
              }
            }).catch(function() { /* text layer optional – silently skip */ });

            if (pagePending !== null) {
              var nextNum = pagePending;
              pagePending = null;
              renderPage(nextNum);
            }
          });
        }).catch(function(err) {
          console.error('Page render error:', err);
          isRendering = false;
        });

        updateStatus();
        window.scrollTo(0, 0);
      }

      function queueRenderPage(num) {
        if (isRendering) {
          pagePending = num;
        } else {
          renderPage(num);
        }
      }

      function onPrevPage() {
        if (currentPage <= 1) return;
        currentPage--;
        queueRenderPage(currentPage);
      }

      function onNextPage() {
        if (currentPage >= totalPages) return;
        currentPage++;
        queueRenderPage(currentPage);
      }

      window.__jumpToPage = function(num, flashId) {
        var target = parseInt(num, 10);
        if (flashId) {
          window.__pendingFlashId = String(flashId);
        }
        if (target >= 1 && target <= totalPages) {
          currentPage = target;
          queueRenderPage(currentPage);
        }
      };

      document.getElementById('prev-page').addEventListener('click', onPrevPage);
      document.getElementById('next-page').addEventListener('click', onNextPage);

      // Interactive Direct Page Input
      function showJumpInput() {
        if (!pageStatus || !pageJumpForm || !pageJumpInput) return;
        pageStatus.style.display = 'none';
        pageJumpForm.style.display = 'flex';
        if (pageJumpTotal) pageJumpTotal.textContent = '/ ' + totalPages;
        pageJumpInput.max = totalPages;
        pageJumpInput.value = '';
        pageJumpInput.placeholder = String(currentPage);
        setTimeout(function() {
          pageJumpInput.focus();
          if (pageJumpInput.select) pageJumpInput.select();
        }, 50);
      }

      function hideJumpInput() {
        if (!pageStatus || !pageJumpForm) return;
        pageJumpForm.style.display = 'none';
        pageStatus.style.display = 'inline';
      }

      if (pageStatus) {
        pageStatus.addEventListener('click', function(e) {
          e.stopPropagation();
          showJumpInput();
        });
      }

      if (pageJumpForm) {
        pageJumpForm.addEventListener('submit', function(e) {
          e.preventDefault();
          var val = parseInt(pageJumpInput.value.trim(), 10);
          if (!isNaN(val) && val >= 1 && val <= totalPages) {
            if (val !== currentPage) {
              currentPage = val;
              queueRenderPage(currentPage);
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify({
                  type: 'PAGE_JUMP_PLAY_SOUND',
                  page: val
                }));
              }
            }
            hideJumpInput();
          } else {
            hideJumpInput();
          }
        });
      }

      document.addEventListener('click', function(e) {
        if (pageStatusWrap && !pageStatusWrap.contains(e.target)) {
          hideJumpInput();
        }
      });

      document.getElementById('zoom-in').addEventListener('click', function() {
        currentScale = Math.min(3.0, currentScale + 0.25);
        renderPage(currentPage);
      });
      document.getElementById('zoom-out').addEventListener('click', function() {
        currentScale = Math.max(0.6, currentScale - 0.25);
        renderPage(currentPage);
      });

      // Swipe gesture navigation
      var touchStartX = 0;
      var touchEndX = 0;
      document.addEventListener('touchstart', function(e) {
        touchStartX = e.changedTouches[0].screenX;
      }, false);
      document.addEventListener('touchend', function(e) {
        touchEndX = e.changedTouches[0].screenX;
        if (touchEndX < touchStartX - 50) {
          onNextPage();
        } else if (touchEndX > touchStartX + 50) {
          onPrevPage();
        }
      }, false);

      // Active selection listener for long-press / text selection (150ms debounce prevents
      // Android WebView from returning empty ranges immediately after long-press)
      var selectionTimer = null;
      document.addEventListener('selectionchange', function() {
        clearTimeout(selectionTimer);
        selectionTimer = setTimeout(function() {
          var sel = window.getSelection();
          if (!sel || sel.isCollapsed) {
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECTION_CLEARED' }));
            }
            return;
          }
          var text = sel.toString().trim();
          if (text.length >= 2) {
            var range = sel.getRangeAt(0);
            var rect = range.getBoundingClientRect();
            if (window.ReactNativeWebView) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'TEXT_SELECTED',
                text: text,
                pageNumber: currentPage,
                coords: {
                  x: rect.left + rect.width / 2,
                  y: rect.top,
                  bottom: rect.bottom,
                  width: rect.width,
                  height: rect.height,
                }
              }));
            }
          }
        }, 150);
      });

      function loadPdf() {
        try {
          pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

          pdfjsLib.getDocument({
            url: fileUrl,
            cMapPacked: true,
            disableRange: false,
            disableStream: false
          }).promise.then(function(doc) {
            pdfDoc = doc;
            totalPages = doc.numPages;
            if (loadingView) loadingView.style.display = 'none';
            renderPage(currentPage);
          }).catch(function(err) {
            console.warn('PDF stream load error:', err);
            var statusText = document.getElementById('status-text');
            if (statusText) statusText.textContent = 'Rendering PDF document...';
          });
        } catch (e) {
          console.error('Init PDF error:', e);
        }
      }

      if (typeof pdfjsLib === 'undefined') {
        setTimeout(loadPdf, 1000);
      } else {
        loadPdf();
      }
    })();
  </script>
</body>
</html>`;
}

// ─── EPUB / HTML Reader Generator ───────────────────────────────────────────
function buildReaderHtml({ chapters, fontSize, fontFamily, lineHeight, marginWidth, themeObj, annotations, initialProgress = 0 }) {
  const fontCss = fontFamily === 'serif'
    ? "font-family: Georgia, 'Times New Roman', serif;"
    : fontFamily === 'mono'
    ? "font-family: 'Courier New', Courier, monospace;"
    : "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;";

  const bodyText = chapters.map((ch, i) => {
    const paragraphs = (ch.content || '')
      .split('\n\n')
      .filter(Boolean)
      .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
      .join('');
    return `<section class="chapter" data-chapter="${i}">
      <h2 class="chapter-title">${ch.title || `Chapter ${i + 1}`}</h2>
      ${paragraphs}
    </section>`;
  }).join('<hr class="chapter-sep">');

  const annotationsJson = JSON.stringify(annotations || []);

  const highlightJs = `
(function() {
  var annotations = ${annotationsJson};

  function applyHighlight(ann) {
    if (!ann || !ann.text) return;
    var targetText = ann.text.trim();
    if (!targetText) return;
    var safeId = String(ann.id);

    var walker = document.createTreeWalker(
      document.getElementById('reader-content'),
      NodeFilter.SHOW_TEXT,
      null,
      false
    );
    var node;
    var matched = false;
    while ((node = walker.nextNode())) {
      var idx = node.nodeValue.indexOf(targetText);
      if (idx !== -1) {
        var before = node.nodeValue.substring(0, idx);
        var match  = node.nodeValue.substring(idx, idx + targetText.length);
        var after  = node.nodeValue.substring(idx + targetText.length);

        var span = document.createElement('span');
        span.className = 'highlight';
        span.setAttribute('data-ann-id', safeId);
        span.setAttribute('data-highlight-id', safeId);
        span.style.cursor = 'pointer';
        span.textContent = match;

        span.addEventListener('click', function(e) {
          e.stopPropagation();
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'SHOW_ANNOTATION',
            annotationId: ann.id,
            text: ann.text,
            note: ann.note || '',
          }));
        });

        var frag = document.createDocumentFragment();
        if (before) frag.appendChild(document.createTextNode(before));
        frag.appendChild(span);
        if (after) frag.appendChild(document.createTextNode(after));
        node.parentNode.replaceChild(frag, node);
        matched = true;
        break;
      }
    }

    if (!matched) {
      var contentRoot = document.getElementById('reader-content');
      if (contentRoot) {
        var walker2 = document.createTreeWalker(contentRoot, NodeFilter.SHOW_TEXT, null, false);
        var textNodes = [];
        var tNode;
        while ((tNode = walker2.nextNode())) {
          if (tNode.nodeValue) textNodes.push(tNode);
        }

        var charStream = [];
        textNodes.forEach(function(tn) {
          var val = tn.nodeValue || '';
          for (var i = 0; i < val.length; i++) {
            charStream.push({ char: val[i], node: tn, offset: i });
          }
          if (val.length > 0 && !/\s$/.test(val)) {
            charStream.push({ char: ' ', node: tn, offset: val.length });
          }
        });

        var collapsedStream = '';
        var streamMap = [];
        for (var i = 0; i < charStream.length; i++) {
          var c = charStream[i].char;
          if (/[\s\u00A0\u200B\u200E\u200F\u00AD]/.test(c)) {
            c = ' ';
          } else if (c === '\u2018' || c === '\u2019') {
            c = "'";
          } else if (c === '\u201C' || c === '\u201D') {
            c = '"';
          }
          if (c === ' ') {
            if (collapsedStream.length > 0 && collapsedStream[collapsedStream.length - 1] !== ' ') {
              collapsedStream += ' ';
              streamMap.push(i);
            }
          } else {
            collapsedStream += c;
            streamMap.push(i);
          }
        }

        function normStr(str) {
          return (str || '')
            .replace(/[\u2018\u2019]/g, "'")
            .replace(/[\u201C\u201D]/g, '"')
            .replace(/[\s\u00A0\u200B\u200E\u200F\u00AD]+/g, ' ')
            .trim();
        }
        var cleanTarget = normStr(targetText);
        var matchIdx = collapsedStream.indexOf(cleanTarget);
        var endStreamIdx = -1;
        if (matchIdx !== -1) {
          endStreamIdx = matchIdx + cleanTarget.length - 1;
        } else {
          var words = cleanTarget.split(' ').filter(Boolean);
          if (words.length >= 2) {
            var headPhrase = words.slice(0, Math.min(3, words.length)).join(' ');
            var tailPhrase = words.slice(-Math.min(3, words.length)).join(' ');
            var hIdx = collapsedStream.indexOf(headPhrase);
            var tIdx = collapsedStream.lastIndexOf(tailPhrase);
            if (hIdx !== -1 && tIdx !== -1 && tIdx >= hIdx) {
              matchIdx = hIdx;
              endStreamIdx = tIdx + tailPhrase.length - 1;
            }
          }
        }

        if (matchIdx !== -1 && endStreamIdx !== -1 && endStreamIdx < streamMap.length) {
          var startCharIdx = streamMap[matchIdx];
          var endCharIdx = streamMap[endStreamIdx];
          var touched = new Map();
          for (var ci = startCharIdx; ci <= endCharIdx; ci++) {
            var info = charStream[ci];
            if (!info || !info.node) continue;
            if (!touched.has(info.node)) {
              touched.set(info.node, { minOffset: info.offset, maxOffset: info.offset });
            } else {
              var entry = touched.get(info.node);
              if (info.offset < entry.minOffset) entry.minOffset = info.offset;
              if (info.offset > entry.maxOffset) entry.maxOffset = info.offset;
            }
          }

          touched.forEach(function(rangeInfo, tn) {
            var origText = tn.nodeValue || '';
            var lStart = Math.min(rangeInfo.minOffset, origText.length);
            var lEnd = Math.min(origText.length, rangeInfo.maxOffset + 1);
            if (lStart >= lEnd) return;

            var before = origText.substring(0, lStart);
            var matchPart = origText.substring(lStart, lEnd);
            var after = origText.substring(lEnd);

            var span = document.createElement('span');
            span.className = 'highlight';
            span.setAttribute('data-ann-id', safeId);
            span.setAttribute('data-highlight-id', safeId);
            span.style.cursor = 'pointer';
            span.textContent = matchPart;

            span.addEventListener('click', function(e) {
              e.stopPropagation();
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'SHOW_ANNOTATION',
                annotationId: ann.id,
                text: ann.text,
                note: ann.note || '',
              }));
            });

            var frag = document.createDocumentFragment();
            if (before) frag.appendChild(document.createTextNode(before));
            frag.appendChild(span);
            if (after) frag.appendChild(document.createTextNode(after));
            if (tn.parentNode) {
              tn.parentNode.replaceChild(frag, tn);
            }
          });
          matched = true;
        }
      }
    }
  }

  function restoreAllHighlights() {
    annotations.forEach(function(ann) { applyHighlight(ann); });
    if (window.__pendingFlashId) {
      window.__flashHighlight(window.__pendingFlashId);
    }
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'PAGE_RENDERED',
        page: 1
      }));
    }
  }

  window.__applyHighlight = function(ann) {
    annotations.push(ann);
    applyHighlight(ann);
  };

  window.__jumpToChapter = function(idx, flashId) {
    if (flashId) {
      window.__pendingFlashId = String(flashId);
    }
    var el = document.querySelector('[data-chapter="' + idx + '"]');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
    if (window.__pendingFlashId) {
      setTimeout(function() {
        window.__flashHighlight(window.__pendingFlashId);
      }, 300);
    }
  };

  window.__flashHighlight = function(id) {
    if (!id) return;
    var safeId = String(id);
    window.__pendingFlashId = safeId;

    // Remove any existing flash overlays
    var old = document.querySelectorAll('.blue-flash-overlay');
    for (var r = 0; r < old.length; r++) old[r].parentNode.removeChild(old[r]);

    function findAndFlash(attempts) {
      var targets = document.querySelectorAll('[data-highlight-id="' + safeId + '"], [data-ann-id="' + safeId + '"]');
      if (!targets || targets.length === 0) {
        var all = document.querySelectorAll('.highlight');
        for (var i = 0; i < all.length; i++) {
          if (String(all[i].getAttribute('data-highlight-id')) === safeId ||
              String(all[i].getAttribute('data-ann-id')) === safeId) {
            targets = [all[i]];
            break;
          }
        }
      }
      if (targets && targets.length > 0) {
        targets[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        var overlays = [];
        var refParent = document.getElementById('reader-content') || document.body;
        var parentRect = refParent.getBoundingClientRect();

        for (var t = 0; t < targets.length; t++) {
          var rects;
          try {
            var range = document.createRange();
            range.selectNodeContents(targets[t]);
            rects = range.getClientRects();
          } catch(e) {
            rects = [targets[t].getBoundingClientRect()];
          }
          if (!rects || rects.length === 0) {
            rects = [targets[t].getBoundingClientRect()];
          }
          for (var ri = 0; ri < rects.length; ri++) {
            var cr = rects[ri];
            if (cr.width < 1 || cr.height < 1) continue;
            var div = document.createElement('div');
            div.className = 'blue-flash-overlay';
            div.style.top = (cr.top - parentRect.top + refParent.scrollTop) + 'px';
            div.style.left = (cr.left - parentRect.left + refParent.scrollLeft) + 'px';
            div.style.width = cr.width + 'px';
            div.style.height = cr.height + 'px';
            refParent.appendChild(div);
            overlays.push(div);
          }
        }
        setTimeout(function() {
          for (var o = 0; o < overlays.length; o++) {
            try { overlays[o].parentNode.removeChild(overlays[o]); } catch(e) {}
          }
          window.__pendingFlashId = null;
        }, 3200);
      } else if (attempts > 0) {
        setTimeout(function() { findAndFlash(attempts - 1); }, 150);
      }
    }
    findAndFlash(12);
  };

  // Active selection listener (150ms debounce prevents Android WebView from
  // returning empty ranges immediately after long-press before context menu settles)
  var epubSelTimer = null;
  document.addEventListener('selectionchange', function() {
    clearTimeout(epubSelTimer);
    epubSelTimer = setTimeout(function() {
      var sel = window.getSelection();
      if (!sel || sel.isCollapsed) {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECTION_CLEARED' }));
        }
        return;
      }
      var text = sel.toString().trim();
      if (text.length >= 2) {
        var range = sel.getRangeAt(0);
        var rect  = range.getBoundingClientRect();
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'TEXT_SELECTED',
            text: text,
            pageNumber: 1,
            coords: {
              x: rect.left + rect.width / 2,
              y: rect.top,
              bottom: rect.bottom,
              width: rect.width,
              height: rect.height,
            }
          }));
        }
      }
    }, 150);
  });

  var ticking = false;
  window.addEventListener('scroll', function() {
    if (!ticking) {
      requestAnimationFrame(function() {
        var scrollTop    = window.scrollY || 0;
        var docHeight    = document.body.scrollHeight - window.innerHeight;
        var progress     = docHeight > 0 ? Math.round((scrollTop / docHeight) * 100) : 0;
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'SCROLL_PROGRESS',
          progress: progress,
        }));
        ticking = false;
      });
      ticking = true;
    }
  });

  restoreAllHighlights();

  try {
    var contentEl = document.getElementById('reader-content');
    var rawText = (contentEl ? contentEl.innerText : document.body.innerText) || '';
    var epubWordCount = rawText.trim().split(/\s+/).filter(Boolean).length;
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'PAGE_TEXT_EXTRACTED',
        page: 1,
        wordCount: epubWordCount
      }));
    }
  } catch(e) {}

  if (${Number(initialProgress) || 0} > 0) {
    setTimeout(function() {
      var docHeight = document.body.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        window.scrollTo({ top: Math.round(docHeight * (${Number(initialProgress) || 0} / 100)), behavior: 'smooth' });
      }
    }, 250);
  }
})();
`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=3">
<style>
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  -webkit-user-select: text !important;
  user-select: text !important;
  -webkit-touch-callout: default !important;
}
html, body {
  background-color: ${themeObj.background};
  color: ${themeObj.text};
  ${fontCss}
  font-size: ${Math.max(18, fontSize)}px;
  line-height: ${Math.max(1.65, lineHeight)};
  -webkit-font-smoothing: antialiased;
}
/* Enhanced 94% Viewport Width for Reader */
#reader-content {
  position: relative;
  width: 94vw;
  max-width: 94%;
  margin: 0 auto;
  padding: 24px 0 90px;
  word-wrap: break-word;
  overflow-wrap: break-word;
}
.chapter { margin-bottom: 32px; }
.chapter-title {
  font-size: ${Math.round(fontSize * 1.35)}px;
  font-weight: 700;
  color: ${themeObj.heading};
  margin-bottom: 18px;
  margin-top: 10px;
  line-height: 1.3;
}
p { margin-bottom: 16px; text-align: justify; }
hr.chapter-sep {
  border: none;
  border-top: 1px solid ${themeObj.border};
  margin: 32px 0;
}
.highlight {
  background-color: transparent !important;
  border-bottom: none !important;
  border-radius: 3px !important;
  cursor: pointer;
}
@keyframes bluePulseOverlay {
  0%   { opacity: 0; }
  10%  { opacity: 1; }
  30%  { opacity: 0.3; }
  50%  { opacity: 1; }
  70%  { opacity: 0.3; }
  85%  { opacity: 0.9; }
  100% { opacity: 0; }
}
.blue-flash-overlay {
  position: absolute;
  background-color: rgba(37, 99, 235, 0.35);
  border-radius: 3px;
  pointer-events: none;
  z-index: 9999;
  animation: bluePulseOverlay 3s ease-in-out forwards;
}
::selection      { background-color: rgba(180, 213, 254, 0.5) !important; mix-blend-mode: multiply !important; }
::-moz-selection { background-color: rgba(180, 213, 254, 0.5) !important; mix-blend-mode: multiply !important; }
</style>
</head>
<body>
<div id="reader-content">${bodyText}</div>
<script>${highlightJs}</script>
</body>
</html>`;
}

// ─── Main Reader Screen ─────────────────────────────────────────────────────

export default function ReaderScreen() {
  useKeepAwake();

  const { id, flashHighlightId, highlightId, page } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useAppTheme();

  const {
    readingProgress,
    theme,
    fontFamily,
    fontSize,
    lineHeight,
    marginWidth,
    soundEnabled,
    library,
    updateProgress,
    updateBookCover,
    setTheme,
    setFontFamily,
    setFontSize,
    setLineHeight,
    recordPageReadingTime,
    recordHighlightCreated,
    recordNoteCreated,
    bumpAnnotationsVersion,
  } = useReaderStore();

  const webViewRef = useRef(null);
  const flashTimerRef = useRef(null);
  const flashStartTimerRef = useRef(null);
  const flashSettleTimerRef = useRef(null);
  const pendingFlashHighlightIdRef = useRef(null);
  const currentPageRef = useRef(null);
  const activePageNumberRef = useRef(1);
  const pageWordCountsRef = useRef({});
  const accumulatedPageSecRef = useRef(0);
  const intervalStartRef = useRef(Date.now());
  const isTimerRunningRef = useRef(true);

  const pausePageTimer = useCallback(() => {
    if (isTimerRunningRef.current) {
      const now = Date.now();
      const elapsed = (now - intervalStartRef.current) / 1000;
      accumulatedPageSecRef.current += Math.max(0, elapsed);
      isTimerRunningRef.current = false;
    }
  }, []);

  const resumePageTimer = useCallback(() => {
    if (!isTimerRunningRef.current) {
      intervalStartRef.current = Date.now();
      isTimerRunningRef.current = true;
    }
  }, []);

  const commitCurrentPageDuration = useCallback(() => {
    let totalSec = accumulatedPageSecRef.current;
    if (isTimerRunningRef.current) {
      totalSec += (Date.now() - intervalStartRef.current) / 1000;
    }
    accumulatedPageSecRef.current = 0;
    intervalStartRef.current = Date.now();
    return Math.min(Math.max(0, totalSec), 300); // capped at 300s (5m)
  }, []);

  const [book, setBook] = useState(null);
  const [isPdf, setIsPdf] = useState(false);
  const [webViewSource, setWebViewSource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState('Opening document...');
  const [scrollProgress, setScrollProgress] = useState(0);

  // Active selection for floating native action bar
  const [selectionData, setSelectionData] = useState(null);

  // Active flash highlight ID (temporary blue highlight flash on jump)
  const [flashingHighlightId, setFlashingHighlightId] = useState(null);

  // Annotations
  const [annotations, setAnnotations] = useState([]);
  const [noteModalVisible, setNoteModalVisible] = useState(false);
  const [pendingText, setPendingText] = useState('');
  const [pendingPageNumber, setPendingPageNumber] = useState(1);
  const [noteInput, setNoteInput] = useState('');

  // ── Trigger Highlight Flash Function ──────────────────────────────────────
  const triggerHighlightFlash = useCallback((rawId) => {
    if (!rawId) return;
    const targetId = String(rawId);
    setFlashingHighlightId(targetId);

    if (flashStartTimerRef.current) {
      clearTimeout(flashStartTimerRef.current);
    }
    if (flashTimerRef.current) {
      clearTimeout(flashTimerRef.current);
    }

    const flashJs = `
      (function() {
        var id = ${JSON.stringify(targetId)};
        function tryFlash(attempts) {
          if (window.__flashHighlight) {
            window.__flashHighlight(id);
          } else if (attempts > 0) {
            setTimeout(function() { tryFlash(attempts - 1); }, 100);
          }
        }
        tryFlash(15);
      })();
      true;
    `;
    webViewRef.current?.injectJavaScript(flashJs);

    // Automatically stop animation and reset flashingHighlightId to null after 3500ms
    flashTimerRef.current = setTimeout(() => {
      setFlashingHighlightId(null);
    }, 3500);
  }, []);

  // Cleanup timers, audio, and record final page reading duration on unmount
  useEffect(() => {
    return () => {
      if (flashStartTimerRef.current) clearTimeout(flashStartTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (flashSettleTimerRef.current) clearTimeout(flashSettleTimerRef.current);

      // Record final page reading time if >= 4s
      const p = activePageNumberRef.current;
      const duration = commitCurrentPageDuration();
      const wordCount = pageWordCountsRef.current[p] || 0;
      if (duration >= 4 && wordCount > 0 && id) {
        try {
          useReaderStore.getState().recordPageReadingTime(id, {
            page: p,
            wordCount,
            secondsSpent: duration,
          });
        } catch (e) {}
      }

      try {
        unloadPageTurnSound();
      } catch (e) {
        // Safe fallback
      }
    };
  }, [id, commitCurrentPageDuration]);

  // ── Handle flashHighlightId from route params (e.g. from Library screen) ──
  useEffect(() => {
    const targetId = flashHighlightId || highlightId;
    if (targetId) {
      const safeId = String(targetId);
      pendingFlashHighlightIdRef.current = safeId;
      if (!loading && webViewSource) {
        if (flashSettleTimerRef.current) clearTimeout(flashSettleTimerRef.current);
        flashSettleTimerRef.current = setTimeout(() => {
          if (pendingFlashHighlightIdRef.current) {
            triggerHighlightFlash(pendingFlashHighlightIdRef.current);
            pendingFlashHighlightIdRef.current = null;
          }
        }, 500);
      }
      try {
        router.setParams({ flashHighlightId: undefined, highlightId: undefined });
      } catch (e) {}
    }
  }, [flashHighlightId, highlightId, loading, webViewSource, triggerHighlightFlash]);

  // ── Dynamic Page Jump when page param changes ─────────────────────────────
  useEffect(() => {
    if (page && webViewRef.current) {
      const p = parseInt(page, 10);
      if (p) {
        if (isPdf) {
          webViewRef.current.injectJavaScript(
            `if (window.__jumpToPage) { window.__jumpToPage(${p}); } true;`
          );
        } else {
          webViewRef.current.injectJavaScript(
            `if (window.__jumpToChapter) { window.__jumpToChapter(${p}); } true;`
          );
        }
      }
    }
  }, [page, isPdf]);

  // Annotation detail popup
  const [annotPopupVisible, setAnnotPopupVisible] = useState(false);
  const [activeAnnotation, setActiveAnnotation] = useState(null);
  const [editNoteInput, setEditNoteInput] = useState('');
  const [editMode, setEditMode] = useState(false);

  // Settings & annotation panels
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [annotListVisible, setAnnotListVisible] = useState(false);

  const anyModalOpen = noteModalVisible || annotPopupVisible || settingsVisible || annotListVisible;

  // Track active reading time: pause timer when app is in background or modals are visible
  useEffect(() => {
    const isAppActive = AppState.currentState === 'active';
    if (!isAppActive || anyModalOpen) {
      pausePageTimer();
    } else {
      resumePageTimer();
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || anyModalOpen) {
        pausePageTimer();
      } else {
        resumePageTimer();
      }
    });

    return () => sub.remove();
  }, [anyModalOpen, pausePageTimer, resumePageTimer]);

  const themeObj = READER_THEMES[theme] || READER_THEMES.sepia;

  // ── Document Loading ───────────────────────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    async function init() {
      if (!id) return;
      setLoading(true);

      const storeBook = library.find((b) => b.id === id);
      if (!storeBook) {
        Alert.alert('Document Not Found', 'This document is not in your library.', [
          { text: 'Go Back', onPress: () => router.back() },
        ]);
        return;
      }

      const localPath = storeBook.localPath || storeBook.localEpubPath || storeBook.fileUri;
      if (!localPath) {
        Alert.alert('No Local File', 'No local file path found for this document.', [
          { text: 'Go Back', onPress: () => router.back() },
        ]);
        return;
      }

      setLoadingStatus('Verifying file on device...');
      const info = await FileSystem.getInfoAsync(localPath);
      if (!info.exists) {
        Alert.alert(
          'File Missing',
          'The document file was not found on your device. Please re-import it.',
          [{ text: 'Go Back', onPress: () => router.back() }]
        );
        return;
      }

      if (!mounted) return;
      setBook(storeBook);

      setLoadingStatus('Loading annotations...');
      const savedAnnotations = await getAnnotationsForBook(id);
      if (mounted) setAnnotations(savedAnnotations);

      const isPdfFile = isPdfDocument(storeBook);
      setIsPdf(isPdfFile);

      if (isPdfFile) {
        setLoadingStatus('Initializing PDF viewer...');
        const fileUri = localPath.startsWith('file://') ? localPath : `file://${localPath}`;

        // Restore the last page the user was on (or jumped to via params)
        const paramPage = page ? parseInt(page, 10) : null;
        const savedProgress = readingProgress[id];
        const lastPage = paramPage || (savedProgress?.currentPage
          ? savedProgress.currentPage + 1   // currentPage is 0-based in store
          : storeBook.lastPage || 1);

        activePageNumberRef.current = lastPage;

        const pdfHtml = buildPdfViewerHtml({
          fileUri,
          themeObj: READER_THEMES[theme] || READER_THEMES.sepia,
          title: storeBook.title,
          initialPage: lastPage,
          annotations: savedAnnotations,
          bottomInset: insets.bottom,
        });

        if (mounted) {
          setWebViewSource({ html: pdfHtml, baseUrl: 'file://' });
          setLoading(false);
        }
      } else {
        setLoadingStatus('Parsing document content...');
        let chapters = [];
        try {
          if (storeBook.fileType === 'epub' || localPath.toLowerCase().endsWith('.epub')) {
            const base64Data = await FileSystem.readAsStringAsync(localPath, {
              encoding: FileSystem.EncodingType.Base64,
            });
            chapters = await parseEpubFromBase64(base64Data);
          } else {
            const rawText = await FileSystem.readAsStringAsync(localPath, {
              encoding: FileSystem.EncodingType.UTF8,
            });
            chapters = parseTextContent(rawText, storeBook.title || 'Chapter');
          }
        } catch (err) {
          console.warn('[ReaderScreen] Parsing error:', err.message);
          chapters = [{ title: storeBook.title || 'Document', content: 'Unable to parse document format.' }];
        }

        setLoadingStatus('Rendering document...');
        const savedProgress = readingProgress[id];
        const lastScrollProgress = savedProgress?.progressPercent || 0;

        const html = buildReaderHtml({
          chapters,
          fontSize,
          fontFamily,
          lineHeight,
          marginWidth,
          themeObj: READER_THEMES[theme] || READER_THEMES.sepia,
          annotations: savedAnnotations,
          initialProgress: lastScrollProgress,
        });

        if (mounted) {
          setWebViewSource({ html });
          setLoading(false);
        }
      }
    }

    init();
    return () => {
      mounted = false;
    };
  }, [id]);

  // ── Rebuild HTML when typography/theme changes (for text/epub) ─────────────
  useEffect(() => {
    if (!book || !webViewSource || isPdf) return;

    async function rebuild() {
      let chapters = [];
      try {
        chapters = await loadDynamicBookChapters(book);
      } catch {
        chapters = [{ title: book.title || 'Document', content: '' }];
      }
      const html = buildReaderHtml({
        chapters,
        fontSize,
        fontFamily,
        lineHeight,
        marginWidth,
        themeObj: READER_THEMES[theme] || READER_THEMES.sepia,
        annotations,
      });
      setWebViewSource({ html });
    }
    rebuild();
  }, [fontSize, fontFamily, lineHeight, marginWidth, theme]);

  // ── WebView Message Handler ───────────────────────────────────────────────
  const handleWebViewMessage = useCallback(async (event) => {
    let msg;
    try {
      msg = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }

    if (msg.type === 'SCROLL_PROGRESS') {
      setScrollProgress(msg.progress);
      if (book) updateProgress(book.id, msg.progress, 100);
      return;
    }

    if (msg.type === 'PAGE_RENDERED') {
      if (pendingFlashHighlightIdRef.current) {
        const idToFlash = pendingFlashHighlightIdRef.current;
        if (flashSettleTimerRef.current) clearTimeout(flashSettleTimerRef.current);
        flashSettleTimerRef.current = setTimeout(() => {
          triggerHighlightFlash(idToFlash);
          pendingFlashHighlightIdRef.current = null;
        }, 400);
      }
      return;
    }

    if (msg.type === 'PAGE_TEXT_EXTRACTED') {
      const p = msg.page || 1;
      const count = msg.wordCount || 0;
      pageWordCountsRef.current[p] = count;
      return;
    }

    if (msg.type === 'PAGE_JUMP_PLAY_SOUND') {
      if (soundEnabled) {
        try { playPageTurnSound(); } catch (e) {}
      }
      return;
    }

    if (msg.type === 'PDF_PAGE') {
      const newPage = msg.page || 1;
      const prevPage = activePageNumberRef.current;

      // Track duration spent on specific page and update cumulative WPM when navigating away
      if (prevPage && prevPage !== newPage) {
        const duration = commitCurrentPageDuration();
        const prevWordCount = pageWordCountsRef.current[prevPage] || 0;
        if (duration >= 4 && prevWordCount > 0 && id) {
          recordPageReadingTime(id, {
            page: prevPage,
            wordCount: prevWordCount,
            secondsSpent: duration,
          });
        }
        activePageNumberRef.current = newPage;
      }

      if (currentPageRef.current !== null && currentPageRef.current !== newPage && soundEnabled) {
        try {
          playPageTurnSound();
        } catch (e) {
          // Safe fallback
        }
      }
      currentPageRef.current = newPage;
      setScrollProgress(msg.progress || 0);
      if (book) updateProgress(book.id, newPage - 1, msg.totalPages || 1);
      return;
    }

    if (msg.type === 'THUMBNAIL_CAPTURED' && msg.thumbnail && book) {
      updateBookCover(book.id, msg.thumbnail);
      updateBookThumbnail(book.id, msg.thumbnail);
      return;
    }

    if (msg.type === 'TEXT_SELECTED') {
      setSelectionData({
        text: msg.text,
        pageNumber: msg.pageNumber || 1,
        coords: msg.coords || { x: SCREEN_WIDTH / 2, y: 150 },
      });
      return;
    }

    if (msg.type === 'SELECTION_CLEARED') {
      setSelectionData(null);
      return;
    }

    if (msg.type === 'SHOW_ANNOTATION') {
      const ann = annotations.find((a) => a.id === msg.annotationId) || {
        id: msg.annotationId,
        text: msg.text,
        note: msg.note,
      };
      setActiveAnnotation(ann);
      setEditNoteInput(ann.note || '');
      setEditMode(false);
      setAnnotPopupVisible(true);
      return;
    }
  }, [id, annotations, book, soundEnabled, triggerHighlightFlash, recordPageReadingTime, commitCurrentPageDuration]);

  // ── Native Floating Bar Actions ───────────────────────────────────────────
  const handleNativeHighlight = async () => {
    if (!selectionData?.text) return;
    try {
      const ann = await addAnnotation(id, {
        text: selectionData.text,
        note: '',
        color: '#ffe06680',
        chapterIndex: selectionData.pageNumber || 0,
        page: selectionData.pageNumber || 1,
        coords: selectionData.coords,
        bookTitle: book?.title || '',
      });
      setAnnotations((prev) => [ann, ...prev]);
      recordHighlightCreated?.();
      webViewRef.current?.injectJavaScript(
        `if (window.__applyHighlight) { window.__applyHighlight(${JSON.stringify(ann)}); } window.getSelection().removeAllRanges(); true;`
      );
    } catch (err) {
      console.warn('[ReaderScreen] Highlight save error:', err.message);
    } finally {
      setSelectionData(null);
    }
  };

  const handleNativeAddNote = () => {
    if (!selectionData?.text) return;
    setPendingText(selectionData.text);
    setPendingPageNumber(selectionData.pageNumber || 1);
    setNoteInput('');
    setSelectionData(null);
    setNoteModalVisible(true);
  };

  // ── Save note from modal ──────────────────────────────────────────────────
  const handleSaveNote = async () => {
    if (!pendingText) return;
    try {
      const ann = await addAnnotation(id, {
        text: pendingText,
        note: noteInput.trim(),
        color: '#ffe06680',
        chapterIndex: pendingPageNumber || 0,
        page: pendingPageNumber || 1,
        coords: selectionData?.coords,
        bookTitle: book?.title || '',
      });
      setAnnotations((prev) => [ann, ...prev]);
      recordHighlightCreated?.();
      if (noteInput.trim()) {
        recordNoteCreated?.();
      }
      webViewRef.current?.injectJavaScript(
        `if (window.__applyHighlight) { window.__applyHighlight(${JSON.stringify(ann)}); } window.getSelection().removeAllRanges(); true;`
      );
    } catch (err) {
      Alert.alert('Save Error', err.message);
    } finally {
      setNoteModalVisible(false);
      setPendingText('');
      setNoteInput('');
    }
  };

  // ── Jump to Annotation in Document ────────────────────────────────────────
  const handleJumpToAnnotation = (ann) => {
    setAnnotListVisible(false);
    const targetPage = ann.page !== undefined ? ann.page : (ann.chapterIndex || 1);
    const targetHighlightId = String(ann.id);

    // 1. Play page turn sound if soundEnabled
    if (soundEnabled) {
      try {
        playPageTurnSound();
      } catch (e) {
        // Safe fallback
      }
    }

    // 2. Set pending flash ID in ref
    pendingFlashHighlightIdRef.current = targetHighlightId;

    // 3. Scroll to target page in WebView and trigger flash on settle
    if (isPdf) {
      webViewRef.current?.injectJavaScript(
        `if (window.__jumpToPage) { window.__jumpToPage(${targetPage}, ${JSON.stringify(targetHighlightId)}); } true;`
      );
    } else {
      webViewRef.current?.injectJavaScript(
        `if (window.__jumpToChapter) { window.__jumpToChapter(${targetPage}, ${JSON.stringify(targetHighlightId)}); } true;`
      );
    }
  };

  // ── Update / Delete annotation ────────────────────────────────────────────
  const handleUpdateAnnotation = async () => {
    if (!activeAnnotation) return;
    try {
      const updated = await updateAnnotation(id, activeAnnotation.id, { note: editNoteInput.trim() });
      if (updated) {
        setAnnotations((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setActiveAnnotation(updated);
        if (editNoteInput.trim()) {
          recordNoteCreated?.();
        }
      }
    } catch (err) {
      Alert.alert('Update Error', err.message);
    } finally {
      setEditMode(false);
    }
  };

  const handleDeleteAnnotation = async () => {
    if (!activeAnnotation) return;
    Alert.alert(
      'Remove Highlight',
      'Delete this highlight and its attached comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteAnnotation(id, activeAnnotation.id);
            setAnnotations((prev) => prev.filter((a) => a.id !== activeAnnotation.id));
            bumpAnnotationsVersion?.();
            setAnnotPopupVisible(false);
            setActiveAnnotation(null);
          },
        },
      ]
    );
  };

  const handleEditAnnotationItem = (ann) => {
    setActiveAnnotation(ann);
    setEditNoteInput(ann.note || '');
    setEditMode(true);
    setAnnotListVisible(false);
    setAnnotPopupVisible(true);
  };

  const handleDeleteAnnotationItem = (ann) => {
    Alert.alert(
      'Remove Highlight',
      'Delete this highlight and its attached comment?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteAnnotation(id, ann.id);
            setAnnotations((prev) => prev.filter((a) => a.id !== ann.id));
            bumpAnnotationsVersion?.();
          },
        },
      ]
    );
  };

  const handleAnnotationOverflow = (ann) => {
    Alert.alert(
      'Highlight Options',
      undefined,
      [
        {
          text: 'Edit Note',
          onPress: () => handleEditAnnotationItem(ann),
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => handleDeleteAnnotationItem(ann),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  // ── Loading state ─────────────────────────────────────────────────────────
  if (loading || !book) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: themeObj.background }]}>
        <ActivityIndicator size="large" color={ACCENT_COLOR} />
        <Text style={[styles.loaderText, { color: themeObj.secondaryText }]}>{loadingStatus}</Text>
      </View>
    );
  }

  const iconBackdrop = isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.06)';

  return (
    <View style={[styles.container, { backgroundColor: themeObj.background }]}>
      <StatusBar
        barStyle={themeObj.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={themeObj.background}
      />

      {/* ── Top Header with Safe Area Insets ────────────────────────────── */}
      <View
        style={[
          styles.navBar,
          {
            paddingTop: insets.top + 8,
            backgroundColor: themeObj.overlayBg,
            borderBottomColor: themeObj.border,
          },
        ]}
      >
        <TouchableOpacity
          style={[styles.headerIconBtn, { backgroundColor: iconBackdrop }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Ionicons name="chevron-back" size={20} color={themeObj.text} />
        </TouchableOpacity>

        <View style={styles.navCenter}>
          <Text style={[styles.navTitle, { color: themeObj.heading }]} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={[styles.navProgress, { color: themeObj.secondaryText }]}>
            {scrollProgress}% read
          </Text>
        </View>

        <View style={styles.navActions}>
          {/* Top-right pencil icon opens the slide-up Highlights & Notes sheet */}
          <TouchableOpacity
            style={[styles.headerIconBtn, { backgroundColor: iconBackdrop }]}
            onPress={() => setAnnotListVisible(true)}
            activeOpacity={0.8}
          >
            <Ionicons
              name="pencil-outline"
              size={18}
              color={annotations.length > 0 ? ACCENT_COLOR : themeObj.text}
            />
            {annotations.length > 0 && (
              <View style={styles.annotBadge}>
                <Text style={styles.annotBadgeText}>{annotations.length}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* ── WebView Reader ──────────────────────────────────────────────── */}
      {webViewSource && (
        <WebView
          ref={webViewRef}
          source={webViewSource}
          originWhitelist={['*']}
          allowFileAccess={true}
          allowFileAccessFromFileURLs={true}
          allowUniversalAccessFromFileURLs={true}
          mixedContentMode="always"
          javaScriptEnabled={true}
          domStorageEnabled={true}
          onMessage={handleWebViewMessage}
          style={{ flex: 1, backgroundColor: themeObj.background }}
          scrollEnabled={true}
          showsVerticalScrollIndicator={false}
        />
      )}


      {/* ── Sleek Native Floating Action Bar over WebView on Selection ─── */}
      {selectionData && (
        <View
          style={[
            styles.floatingActionBar,
            {
              top: Math.max(insets.top + 60, Math.min(SCREEN_HEIGHT - 120, (selectionData.coords?.y || 120) - 52)),
              backgroundColor: isDark ? '#1E1E24' : '#FFFFFF',
              borderColor: isDark ? '#334155' : '#E2E8F0',
            },
          ]}
        >
          <TouchableOpacity
            style={styles.floatingActionBtn}
            onPress={handleNativeHighlight}
            activeOpacity={0.8}
          >
            <Ionicons name="brush" size={15} color={ACCENT_COLOR} />
            <Text style={[styles.floatingActionText, { color: colors.primaryText }]}>Highlight</Text>
          </TouchableOpacity>

          <View style={[styles.floatingDivider, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]} />

          <TouchableOpacity
            style={styles.floatingActionBtn}
            onPress={handleNativeAddNote}
            activeOpacity={0.8}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={15} color="#60A5FA" />
            <Text style={[styles.floatingActionText, { color: colors.primaryText }]}>Add Note</Text>
          </TouchableOpacity>

          <View style={[styles.floatingDivider, { backgroundColor: isDark ? '#334155' : '#E2E8F0' }]} />

          <TouchableOpacity
            style={styles.floatingCloseBtn}
            onPress={() => setSelectionData(null)}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={16} color={colors.secondaryText} />
          </TouchableOpacity>
        </View>
      )}

      {/* ── Progress bar indicator ──────────────────────────────────────── */}
      <View style={[styles.progressBarWrapper, { backgroundColor: themeObj.border }]}>
        <View
          style={[
            styles.progressBarFill,
            { width: `${scrollProgress}%`, backgroundColor: ACCENT_COLOR },
          ]}
        />
      </View>

      {/* ══ ADD NOTE MODAL ════════════════════════════════════════════════ */}
      <Modal
        visible={noteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNoteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.noteCard, { backgroundColor: themeObj.cardBg, borderColor: '#334155' }]}>
            <View style={styles.noteCardHandle} />

            <Text style={[styles.noteCardTitle, { color: themeObj.heading }]}>Add Comment</Text>

            <View style={[styles.selectedTextBox, { backgroundColor: themeObj.background, borderColor: themeObj.border }]}>
              <View style={styles.highlightStripe} />
              <Text style={[styles.selectedTextPreview, { color: themeObj.text }]} numberOfLines={3}>
                "{pendingText}"
              </Text>
            </View>

            <TextInput
              style={[styles.noteInput, { backgroundColor: themeObj.background, color: themeObj.text, borderColor: '#334155' }]}
              placeholder="Write your note or comment..."
              placeholderTextColor={themeObj.secondaryText}
              value={noteInput}
              onChangeText={setNoteInput}
              multiline
              numberOfLines={4}
              autoFocus
              textAlignVertical="top"
            />

            <View style={styles.noteCardActions}>
              <TouchableOpacity
                style={styles.noteCancelBtn}
                onPress={() => { setNoteModalVisible(false); setPendingText(''); setNoteInput(''); }}
                activeOpacity={0.8}
              >
                <Text style={styles.noteCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.noteSaveBtn, { backgroundColor: ACCENT_COLOR }]}
                onPress={handleSaveNote}
                activeOpacity={0.8}
              >
                <Ionicons name="checkmark" size={18} color="#FFF" />
                <Text style={styles.noteSaveText}>Save Note</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ══ ANNOTATION DETAIL POPUP ════════════════════════════════════════ */}
      <Modal
        visible={annotPopupVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { setAnnotPopupVisible(false); setEditMode(false); }}
      >
        <TouchableOpacity
          style={styles.annotOverlay}
          activeOpacity={1}
          onPress={() => { setAnnotPopupVisible(false); setEditMode(false); }}
        >
          <TouchableOpacity activeOpacity={1} onPress={() => {}}>
            <View style={[styles.annotDetailCard, { backgroundColor: themeObj.cardBg, borderColor: '#334155' }]}>
              <View style={styles.annotDetailHeader}>
                <View style={styles.annotDetailTitleRow}>
                  <Ionicons name="brush" size={16} color={ACCENT_COLOR} />
                  <Text style={[styles.annotDetailTitle, { color: themeObj.heading }]}>Highlight & Note</Text>
                </View>
                <TouchableOpacity
                  style={[styles.headerIconBtn, { backgroundColor: iconBackdrop, width: 32, height: 32, borderRadius: 16 }]}
                  onPress={() => { setAnnotPopupVisible(false); setEditMode(false); }}
                >
                  <Ionicons name="close" size={18} color={themeObj.secondaryText} />
                </TouchableOpacity>
              </View>

              <View style={[styles.selectedTextBox, { backgroundColor: themeObj.background, borderColor: themeObj.border, marginTop: 0, marginBottom: 14 }]}>
                <View style={styles.highlightStripe} />
                <Text style={[styles.selectedTextPreview, { color: themeObj.text }]} numberOfLines={4}>
                  "{activeAnnotation?.text}"
                </Text>
              </View>

              {editMode ? (
                <TextInput
                  style={[styles.noteInput, { backgroundColor: themeObj.background, color: themeObj.text, borderColor: '#334155' }]}
                  placeholder="Write a note..."
                  placeholderTextColor={themeObj.secondaryText}
                  value={editNoteInput}
                  onChangeText={setEditNoteInput}
                  multiline
                  numberOfLines={3}
                  autoFocus
                  textAlignVertical="top"
                />
              ) : (
                <View style={[styles.noteReadView, { backgroundColor: themeObj.background, borderColor: themeObj.border }]}>
                  <Text style={[styles.noteReadText, { color: activeAnnotation?.note ? themeObj.text : themeObj.secondaryText }]}>
                    {activeAnnotation?.note || 'No comment attached. Tap Edit Note to add one.'}
                  </Text>
                </View>
              )}

              <View style={styles.annotDetailActions}>
                <TouchableOpacity
                  style={[styles.annotActionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.15)', borderColor: '#EF4444' }]}
                  onPress={handleDeleteAnnotation}
                  activeOpacity={0.8}
                >
                  <Ionicons name="trash-outline" size={16} color="#EF4444" />
                  <Text style={[styles.annotActionText, { color: '#EF4444' }]}>Delete</Text>
                </TouchableOpacity>

                {editMode ? (
                  <TouchableOpacity
                    style={[styles.annotActionBtn, { backgroundColor: ACCENT_COLOR, borderColor: ACCENT_COLOR }]}
                    onPress={handleUpdateAnnotation}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="checkmark" size={16} color="#FFF" />
                    <Text style={[styles.annotActionText, { color: '#FFF' }]}>Save Note</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.annotActionBtn, { backgroundColor: `${ACCENT_COLOR}20`, borderColor: ACCENT_COLOR }]}
                    onPress={() => setEditMode(true)}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="pencil-outline" size={16} color={ACCENT_COLOR} />
                    <Text style={[styles.annotActionText, { color: ACCENT_COLOR }]}>Edit Note</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* ══ SLIDE-UP HIGHLIGHTS & NOTES SHEET (QUIET PAPER SPEC) ══════════ */}
      <Modal
        visible={annotListVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAnnotListVisible(false)}
      >
        <View style={styles.sidePanel}>
          <View
            style={[
              styles.sidePanelInner,
              {
                backgroundColor: colors.surface,
                paddingBottom: insets.bottom + 20,
              },
            ]}
          >
            {/* Drag Handle */}
            <View style={[styles.dragHandle, { backgroundColor: colors.hairline }]} />

            {/* Header: Title and grey item count beside it */}
            <View style={styles.sidePanelHeader}>
              <View style={styles.sheetTitleRow}>
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>Highlights</Text>
                {annotations.length > 0 && (
                  <Text style={[styles.sheetCount, { color: colors.secondary }]}>
                    {annotations.length}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => setAnnotListVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.6}
              >
                <Ionicons name="close" size={22} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            {annotations.length === 0 ? (
              <View style={styles.emptyAnnot}>
                <Text style={[styles.emptyAnnotText, { color: colors.secondary }]}>
                  No highlights yet.{'\n'}Long-press text while reading to highlight or comment.
                </Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 16 }}>
                {annotations.map((ann, index) => {
                  const pageNum = ann.chapterIndex || 1;
                  const dateStr = formatQuietDate(ann.createdAt);
                  const captionStr = isPdf ? `Page ${pageNum} · ${dateStr}` : `Chapter ${pageNum} · ${dateStr}`;

                  return (
                    <View key={ann.id}>
                      <View style={styles.sheetHighlightRow}>
                        {/* Tapping row jumps directly to page */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => handleJumpToAnnotation(ann)}
                          style={styles.sheetHighlightContent}
                        >
                          {/* Quote text */}
                          <Text style={[styles.sheetQuoteText, { color: colors.ink, marginBottom: 6 }]}>
                            “{ann.text}”
                          </Text>

                          {/* User's note in regular DM Sans ink underneath */}
                          {!!ann.note && (
                            <Text style={[styles.sheetNoteText, { color: colors.ink }]}>
                              {ann.note}
                            </Text>
                          )}

                          {/* Caption: Page X · 8 Nov 2026 */}
                          <Text style={[styles.sheetCaptionText, { color: colors.secondary }]}>
                            {captionStr}
                          </Text>
                        </TouchableOpacity>

                        {/* Overflow menu for Edit and Delete */}
                        <TouchableOpacity
                          onPress={() => handleAnnotationOverflow(ann)}
                          activeOpacity={0.6}
                          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                          style={styles.sheetOverflowBtn}
                        >
                          <Ionicons name="ellipsis-vertical" size={18} color={colors.secondary} />
                        </TouchableOpacity>
                      </View>

                      {index < annotations.length - 1 && (
                        <View style={[styles.sheetRowDivider, { backgroundColor: colors.hairline }]} />
                      )}
                    </View>
                  );
                })}

                {/* Subtle footer hints matching spec */}
                <View style={styles.sheetFooterHints}>
                  <Text style={[styles.sheetHintText, { color: colors.secondary }]}>
                    Tap a highlight to jump to its page
                  </Text>
                  <Text style={[styles.sheetHintText, { color: colors.secondary }]}>
                    Swipe left to delete
                  </Text>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  loaderText: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 16,
    textAlign: 'center',
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  navCenter: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  navTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  navProgress: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  navActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  annotBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: ACCENT_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  annotBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '900',
  },
  progressBarWrapper: {
    height: 3,
    width: '100%',
  },
  progressBarFill: {
    height: 3,
  },
  // Sleek Native Floating Action Bar over selection
  floatingActionBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 22,
    borderWidth: 1,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 14,
    paddingHorizontal: 6,
    paddingVertical: 5,
    zIndex: 9999,
  },
  floatingActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  floatingActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  floatingDivider: {
    width: 1,
    height: 18,
  },
  floatingCloseBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  noteCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    padding: 20,
    paddingBottom: 36,
  },
  noteCardHandle: {
    width: 38,
    height: 4,
    backgroundColor: '#64748B',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  noteCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  selectedTextBox: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
    padding: 12,
    gap: 10,
  },
  highlightStripe: {
    width: 4,
    borderRadius: 2,
    backgroundColor: '#ffd700',
  },
  selectedTextPreview: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontStyle: 'italic',
  },
  noteInput: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 100,
    marginBottom: 16,
  },
  noteCardActions: {
    flexDirection: 'row',
    gap: 12,
  },
  noteCancelBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteCancelText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 15,
  },
  noteSaveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 6,
  },
  noteSaveText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  annotOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  annotDetailCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    width: SCREEN_WIDTH - 40,
    maxWidth: 480,
  },
  annotDetailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  annotDetailTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  annotDetailTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  noteReadView: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    marginBottom: 16,
    minHeight: 70,
  },
  noteReadText: {
    fontSize: 14,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  annotDetailActions: {
    flexDirection: 'row',
    gap: 10,
  },
  annotActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  annotActionText: {
    fontWeight: '700',
    fontSize: 14,
  },
  sidePanel: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sidePanelInner: {
    maxHeight: SCREEN_HEIGHT * 0.85,
    borderTopLeftRadius: SHAPES.sheetTopRadius,
    borderTopRightRadius: SHAPES.sheetTopRadius,
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 12,
    ...SHADOWS.sheet,
  },
  dragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sidePanelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  sheetTitle: {
    ...TYPOGRAPHY.sheetTitle,
  },
  sheetCount: {
    fontFamily: FONTS.serifRegular,
    fontSize: 20,
    marginLeft: 6,
  },
  sheetHighlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
  },
  sheetHighlightContent: {
    flex: 1,
    marginRight: 8,
  },
  sheetQuoteWrap: {
    flexDirection: 'row',
  },
  amberRule: {
    width: 2,
    marginRight: 10,
    borderRadius: 1,
  },
  sheetQuoteText: {
    ...TYPOGRAPHY.quote,
    flex: 1,
  },
  sheetNoteText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
    paddingLeft: 12,
  },
  sheetCaptionText: {
    ...TYPOGRAPHY.meta,
    marginTop: 8,
    paddingLeft: 12,
  },
  sheetOverflowBtn: {
    padding: 6,
    marginTop: 2,
  },
  sheetRowDivider: {
    height: SPACING.hairline,
    width: '100%',
    marginVertical: 4,
  },
  sheetFooterHints: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 16,
    gap: 4,
  },
  sheetHintText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  emptyAnnot: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  emptyAnnotText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
});
