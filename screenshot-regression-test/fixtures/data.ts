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

// Timestamp helpers for fixtures. Avoid hard-coded absolute dates that drift
// out of a relative-timestamp window ("3 days ago" rendering "4 days ago"
// tomorrow); use offsets from `Date.now()` instead. The harness does not mock
// the clock, so keep fixtures stable within a run and across days.

const DAY = 24 * 60 * 60 * 1000;

export const daysAgo = (days: number) => new Date(Date.now() - days * DAY);

export const daysAgoISO = (days: number) => daysAgo(days).toISOString();
