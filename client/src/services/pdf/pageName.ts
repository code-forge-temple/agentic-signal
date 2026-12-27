/************************************************************************
 *    Copyright (C) 2026 Code Forge Temple                              *
 *    This file is part of agentic-signal project                       *
 *    See the LICENSE file in the project root for license details.     *
 ************************************************************************/

/** The file name of a PDF page's picture. */
export const pdfPageName = (pdf: string, page: number): string => `${pdf} page ${page}.jpg`;

/** The PDF a picture is a page of, by its name; undefined for any other file, such as a photo called "Report page 1.jpg". */
export const pdfOfPage = (name: string): string | undefined => /^(.+\.pdf) page \d+\.jpg$/i.exec(name)?.[1];
