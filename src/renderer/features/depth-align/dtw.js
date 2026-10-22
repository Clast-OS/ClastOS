/**
 * depth-align.js
 * Implementation of feature-based Dynamic Time Warping (DTW) for depth shifting.
 * Ported from Python logic in DTW_new.py.
 */

function isNull(val, definedNull) {
    if (val === undefined || val === null || Number.isNaN(val)) return true;
    if (definedNull !== undefined && val === definedNull) return true;
    const commonNulls = [-999.25, -9999, -9999.25, 999.25, 9999];
    const epsilon = 0.0001;
    return commonNulls.some(n => Math.abs(val - n) < epsilon);
}

/**
 * Z-score normalization
 */
export function normalizeSignal(values, nullValue = -999.25) {
    const n = values.length;
    const validIndices = [];
    for (let i = 0; i < n; i++) {
        if (!isNull(values[i], nullValue)) {
            validIndices.push(i);
        }
    }

    if (validIndices.length === 0) return new Float64Array(n).fill(NaN);

    // 1. Smoothing (Moving Average) - ONLY on valid data
    const window = 5;
    const smoothed = new Float64Array(n).fill(NaN);

    for (let i of validIndices) {
        let sum = 0;
        let count = 0;
        for (let j = i - window; j <= i + window; j++) {
            if (j >= 0 && j < n && !isNull(values[j], nullValue)) {
                sum += values[j];
                count++;
            }
        }
        if (count > 0) smoothed[i] = sum / count;
    }

    // 2. Z-score (Only for valid points)
    let sumVal = 0;
    let validSmoothCount = 0;
    for (let i of validIndices) {
        if (!isNaN(smoothed[i])) {
            sumVal += smoothed[i];
            validSmoothCount++;
        }
    }
    const mean = sumVal / (validSmoothCount || 1);

    let sumSq = 0;
    for (let i of validIndices) {
        if (!isNaN(smoothed[i])) {
            sumSq += Math.pow(smoothed[i] - mean, 2);
        }
    }
    const std = Math.sqrt(sumSq / (validSmoothCount || 1));
    const denom = std + 1e-6;

    const result = new Float64Array(n).fill(NaN);
    for (let i = 0; i < n; i++) {
        if (!isNaN(smoothed[i])) {
            result[i] = (smoothed[i] - mean) / denom;
        }
    }
    return result;
}

/**
 * Detect peaks and troughs.
 * Simulates scipy.signal.find_peaks logic.
 */
export function detectFeatures(signal, originalSignal, prominence = 0.1, distance = 10) {
    const peaks = findLocalExtrema(signal, prominence, distance, originalSignal);
    // For troughs, invert both the signal and the original signal logic for refinement
    const troughs = findLocalExtrema(signal.map(v => (isNaN(v) ? NaN : -v)), prominence, distance, originalSignal ? originalSignal.map(v => -v) : null);

    const features = [];
    peaks.forEach(p => {
        features.push({
            idx: p.idx,
            rawIdx: Math.round(p.idx), // Preserve integer index
            type: 'peak',
            value: signal[Math.round(p.idx)], // Use nearest for normalized value
            originalValue: p.originalValue,
            prominence: p.prominence
        });
    });
    troughs.forEach(t => {
        features.push({
            idx: t.idx,
            rawIdx: Math.round(t.idx), // Preserve integer index
            type: 'trough',
            value: signal[Math.round(t.idx)],
            originalValue: -t.originalValue, // Invert back!
            prominence: t.prominence
        });
    });

    return features.sort((a, b) => a.idx - b.idx);
}

function findLocalExtrema(signal, minProminence, minDistance, originalSignal) {
    const results = [];
    const n = signal.length;

    for (let i = minDistance; i < n - minDistance; i++) {
        const val = signal[i];
        if (isNaN(val)) continue;

        // 1. PLATEAU HANDLING: Check if this is a peak or a plateau center
        let isLocalMax = true;
        let plateauStart = i;
        let plateauEnd = i;

        // Single peak check vs neighbors
        if (signal[i - 1] > val || signal[i + 1] > val) {
            isLocalMax = false;
        }

        if (isLocalMax) {
            // Find the end of the plateau
            while (plateauEnd < n - 1 && signal[plateauEnd + 1] === val) {
                plateauEnd++;
            }

            // A plateau is a peak only if BOTH its surrounding neighbors are LOWER
            // (Note: troughs are handled by inversion before calling this function)
            if (signal[plateauStart - 1] >= val || (plateauEnd < n - 1 && signal[plateauEnd + 1] >= val)) {
                isLocalMax = false;
            }

            if (isLocalMax) {
                const midPoint = (plateauStart + plateauEnd) / 2;

                // 2. STABLE PROMINENCE: Walk left and right to find the highest 'base' before hitting something higher
                let leftMin = val;
                for (let k = plateauStart - 1; k >= 0; k--) {
                    if (signal[k] > val) break;
                    if (signal[k] < leftMin) leftMin = signal[k];
                }

                let rightMin = val;
                for (let k = plateauEnd + 1; k < n; k++) {
                    if (signal[k] > val) break;
                    if (signal[k] < rightMin) rightMin = signal[k];
                }

                const prom = val - Math.max(leftMin, rightMin);

                if (prom >= minProminence) {
                    // QUADRATIC REFINEMENT
                    let refinedIdx = midPoint;
                    let refinedVal = originalSignal ? (originalSignal[plateauStart] + (originalSignal[plateauEnd] || originalSignal[plateauStart])) / 2 : val;

                    if (plateauStart === plateauEnd) { // Single point refinement
                        const y1 = signal[i - 1];
                        const y2 = val;
                        const y3 = signal[i + 1];
                        const denom = (y1 - 2 * y2 + y3);
                        if (Math.abs(denom) > 1e-6) {
                            const offset = 0.5 * (y1 - y3) / denom;
                            if (Math.abs(offset) <= 0.5) {
                                refinedIdx = i + offset;
                                if (originalSignal) {
                                    const v1 = originalSignal[i - 1];
                                    const v2 = originalSignal[i];
                                    const v3 = originalSignal[i + 1];
                                    refinedVal = v2 - 0.25 * Math.pow(v1 - v3, 2) / (v1 - 2 * v2 + v3 || 1e-6);
                                }
                            }
                        }
                    }

                    results.push({
                        idx: refinedIdx,
                        prominence: prom,
                        originalValue: refinedVal
                    });

                    // Skip the rest of the plateau
                    i = plateauEnd;
                }
            }
        }
    }
    return results;
}

/**
 * Feature matching using DTW
 */
export function matchFeaturesDTW(refFeatures, tgtFeatures, refSignal, tgtSignal, maxShift = 150, windowSize = 10, shiftBias = 0) {
    const n_ref = refFeatures.length;
    const n_tgt = tgtFeatures.length;
    if (n_ref === 0 || n_tgt === 0) return [];

    const INF = 1e10;
    const cost = Array.from({ length: n_ref + 1 }, () => new Float64Array(n_tgt + 1).fill(INF));
    const parent = new Map();

    cost[0][0] = 0;

    for (let i = 0; i <= n_ref; i++) {
        for (let j = 0; j <= n_tgt; j++) {
            if (i === 0 && j === 0) continue;

            // Match
            if (i > 0 && j > 0) {
                const rf = refFeatures[i - 1];
                const tf = tgtFeatures[j - 1];

                // Use depth difference for shift check if available, otherwise index difference
                const shift = (rf.depth !== undefined && tf.depth !== undefined)
                    ? Math.abs(tf.depth - rf.depth)
                    : Math.abs(tf.idx - rf.idx);

                if (shift <= maxShift) {
                    const mCost = computeMatchCost(rf, tf, refSignal, tgtSignal, windowSize, shiftBias);
                    const total = cost[i - 1][j - 1] + mCost;
                    if (total < cost[i][j]) {
                        cost[i][j] = total;
                        parent.set(`${i},${j}`, [i - 1, j - 1, 'match']);
                    }
                }
            }

            // Skip Ref
            if (i > 0) {
                const total = cost[i - 1][j] + 1.5;
                if (total < cost[i][j]) {
                    cost[i][j] = total;
                    parent.set(`${i},${j}`, [i - 1, j, 'skip_ref']);
                }
            }

            // Skip Tgt
            if (j > 0) {
                const total = cost[i][j - 1] + 1.5;
                if (total < cost[i][j]) {
                    cost[i][j] = total;
                    parent.set(`${i},${j}`, [i, j - 1, 'skip_tgt']);
                }
            }
        }
    }

    // Backtrack
    const matches = [];
    let currI = n_ref, currJ = n_tgt;
    while (parent.has(`${currI},${currJ}`)) {
        const [pI, pJ, move] = parent.get(`${currI},${currJ}`);
        if (move === 'match') {
            matches.push({
                refIdx: refFeatures[pI].rawIdx,
                tgtIdx: tgtFeatures[pJ].rawIdx,
                refRawIdx: refFeatures[pI].rawIdx,
                tgtRawIdx: tgtFeatures[pJ].rawIdx,
                confidence: 1.0 / (1.0 + cost[currI][currJ] - cost[pI][pJ]) // Simple confidence heuristic
            });
        }
        currI = pI;
        currJ = pJ;
    }

    return matches.reverse();
}

/**
 * Post-process matches to ensure geological consistency
 * @param {number} minShift - Prune matches whose |depth shift| is below this
 *   minimum (depth units). Matches with shift < minShift are already aligned
 *   and only add visual noise (horizontal lines on the matching track).
 */
export function filterMatches(matches, refData, tgtData, maxStretch = 2.0, refSpacing = 10, tgtSpacing = 10, minShift = 1.0) {
    if (matches.length === 0) return [];

    // 1. Bidirectional Proximity Merging
    // Merge nearby anchors on BOTH reference AND target tracks.
    // When two matches share a similar depth on either side, keep only the
    // one with the larger absolute shift (more geological significance).
    // Tolerance is in depth units: spacing settings are depth units and
    // refData/tgtData carry the curve's real sampling step.
    const TOLERANCE = Math.max(refSpacing * refData.depthStep, tgtSpacing * tgtData.depthStep, 1.0);

    // Helper: merge a sorted list of matches by proximity on a given depth key
    const mergeByProximity = (list, depthKeyFn) => {
        if (list.length === 0) return [];
        const merged = [list[0]];
        for (let i = 1; i < list.length; i++) {
            const last = merged[merged.length - 1];
            const curr = list[i];
            if (Math.abs(depthKeyFn(curr) - depthKeyFn(last)) < TOLERANCE) {
                // Collision: keep the one with the larger shift
                if (curr.shift > last.shift) {
                    merged[merged.length - 1] = curr;
                }
            } else {
                merged.push(curr);
            }
        }
        return merged;
    };

    // Enrich with depth and shift data
    const enriched = matches.map(m => {
        const d_ref = (refData.depths && refData.depths[m.refIdx]) || m.refIdx;
        const d_tgt = (tgtData.depths && tgtData.depths[m.tgtIdx]) || m.tgtIdx;
        return {
            ...m,
            d_ref,
            d_tgt,
            shift: Math.abs(d_tgt - d_ref),
            refFeatIdx: m.refIdx, // Tag original feature idx for strict check
            tgtFeatIdx: m.tgtIdx
        };
    });

    // Pass 1: Merge by reference depth proximity
    enriched.sort((a, b) => a.refIdx - b.refIdx);
    const afterRefMerge = mergeByProximity(enriched, m => m.d_ref);

    // Pass 2: Merge by target depth proximity
    afterRefMerge.sort((a, b) => a.tgtIdx - b.tgtIdx);
    let filtered = mergeByProximity(afterRefMerge, m => m.d_tgt);

    // Re-sort by reference for monotonicity check
    filtered.sort((a, b) => a.refIdx - b.refIdx);

    // 2. Minimum Shift Filter: prune near-zero-shift matches.
    // If d_ref ≈ d_tgt, the feature is already aligned — no correction needed.
    // These create horizontal lines in the matching track (visual noise).
    filtered = filtered.filter(m => m.shift >= minShift);

    // 2.5 Strict Feature Check: Ensure the merged matches still point to integer feature indices
    // `mergeByProximity` may inherit a tie line, we want to ensure it still ties specifically to
    // the source features instead of arbitrary points between them.
    filtered = filtered.filter(m => m.refIdx === m.refFeatIdx && m.tgtIdx === m.tgtFeatIdx);

    // 3. Monotonicity & Stretch
    // This addresses "anti-correlated" zig-zags and extreme pull/stretch
    const final = [];
    if (filtered.length > 0) final.push(filtered[0]);

    for (let i = 1; i < filtered.length; i++) {
        const prev = final[final.length - 1];
        const curr = filtered[i];

        const d_ref_p = (refData.depths && refData.depths[prev.refIdx]) || prev.refIdx;
        const d_ref_c = (refData.depths && refData.depths[curr.refIdx]) || curr.refIdx;
        const d_tgt_p = (tgtData.depths && tgtData.depths[prev.tgtIdx]) || prev.tgtIdx;
        const d_tgt_c = (tgtData.depths && tgtData.depths[curr.tgtIdx]) || curr.tgtIdx;

        const deltaRef = d_ref_c - d_ref_p;
        const deltaTgt = d_tgt_c - d_tgt_p;

        // Monotonicity check: target depths must strictly increase
        if (deltaTgt <= 0) continue;

        // Stretch/Squeeze check
        const stretch = deltaTgt / deltaRef;
        if (stretch > maxStretch || stretch < 1.0 / maxStretch) continue;

        final.push(curr);
    }

    return final;
}

function computeMatchCost(rf, tf, rs, ts, window, shiftBias = 0) {
    const typePenalty = rf.type !== tf.type ? 2.0 : 0.0;
    const valDiff = Math.abs(rf.value - tf.value);

    // 1. WINDOWED CROSS-CORRELATION (Shape Matching)
    let correlation = 0;
    let count = 0;
    const rIdx = Math.round(rf.idx);
    const tIdx = Math.round(tf.idx);

    let sumR = 0, sumT = 0, sumRR = 0, sumTT = 0, sumRT = 0;

    for (let k = -window; k <= window; k++) {
        const vR = rs[rIdx + k];
        const vT = ts[tIdx + k];
        if (!isNaN(vR) && !isNaN(vT)) {
            sumR += vR;
            sumT += vT;
            sumRR += vR * vR;
            sumTT += vT * vT;
            sumRT += vR * vT;
            count++;
        }
    }

    if (count > 2) {
        const meanR = sumR / count;
        const meanT = sumT / count;
        const varR = sumRR / count - meanR * meanR;
        const varT = sumTT / count - meanT * meanT;
        const cov = sumRT / count - meanR * meanT;

        correlation = cov / (Math.sqrt(varR * varT) + 1e-6);
    }

    // Correlation is 1.0 for perfect match, -1.0 for inverse.
    // Convert to penalty: 0.0 for 1.0 correlation, 2.0 for -1.0 correlation.
    const shapePenalty = (1.0 - correlation) * 2.0;

    // 2. DEPTH SHIFT PENALTY
    // Penalizes the deviation of a pair's shift from `shiftBias` — the
    // anticipated (e.g. globally cross-correlated) depth shift. With the
    // default bias of 0 this is the original absolute-shift penalty; a
    // non-zero bias stops quasi-repetitive intervals from tie-locking onto
    // the one-period alias just because it has the smaller |shift|.
    // Convention: signedShift counts target depth minus reference depth,
    // i.e. a positive pen means the feature sits deeper in the target — the
    // same convention as the `shiftBias` parameter of matchFeaturesDTW.
    const signedShift = (rf.depth !== undefined && tf.depth !== undefined)
        ? (tf.depth - rf.depth)
        : (tf.idx - rf.idx);

    const distPenalty = Math.abs(signedShift - shiftBias) * 0.1;

    return typePenalty + (valDiff * 0.5) + (shapePenalty * 1.5) + distPenalty;
}
/**
 * Computes a depth-shifted (warped) version of a curve based on tie-points.
 * Uses linear interpolation of shifts between tie-points.
 * @param {Object} refData - Reference curve data
 * @param {Object} tgtData - Target curve data to be shifted
 * @param {Array} matches - Tie-points [{refIdx, tgtIdx}]
 * @returns {Float64Array} - Warped target values on reference depth grid
 */
export function applyAlignmentWarp(refData, tgtData, matches) {
    const n = refData.values.length;
    const warped = new Float64Array(n).fill(NaN);

    if (matches.length === 0) return warped;

    // 1. Pre-calculate absolute depths for all tie-points
    // sortedMatches maps refDepth -> tgtDepth
    // Supports fractional refIdx/tgtIdx from refined feature detection
    const sortedMatches = [...matches]
        .map(m => ({
            refDepth: refData.depthStart + m.refIdx * refData.depthStep,
            tgtDepth: tgtData.depthStart + m.tgtIdx * tgtData.depthStep
        }))
        .sort((a, b) => a.refDepth - b.refDepth);

    // 2. Physical depth mapping function
    const getTargetDepthAt = (refDepth) => {
        // Before first tie-point: apply the constant shift from the first match
        if (refDepth <= sortedMatches[0].refDepth) {
            const firstShift = sortedMatches[0].tgtDepth - sortedMatches[0].refDepth;
            return refDepth + firstShift;
        }
        // After last tie-point: apply the constant shift from the last match
        if (refDepth >= sortedMatches[sortedMatches.length - 1].refDepth) {
            const lastShift = sortedMatches[sortedMatches.length - 1].tgtDepth - sortedMatches[sortedMatches.length - 1].refDepth;
            return refDepth + lastShift;
        }

        // Between tie-points: linear interpolation of the MAPPING
        for (let i = 0; i < sortedMatches.length - 1; i++) {
            const p1 = sortedMatches[i];
            const p2 = sortedMatches[i + 1];
            if (refDepth >= p1.refDepth && refDepth <= p2.refDepth) {
                const t = (refDepth - p1.refDepth) / (p2.refDepth - p1.refDepth);
                return p1.tgtDepth + t * (p2.tgtDepth - p1.tgtDepth);
            }
        }
        return refDepth; // Should not reach here
    };

    // 3. Calculate warped values using fractional depth sampling
    for (let i = 0; i < n; i++) {
        const refDepth = refData.depthStart + i * refData.depthStep;
        const targetDepth = getTargetDepthAt(refDepth);

        // Convert target depth back to fractional index in the target array
        const sourceIdx = (targetDepth - tgtData.depthStart) / tgtData.depthStep;

        // Linear interpolation on target values
        const i0 = Math.floor(sourceIdx);
        const i1 = i0 + 1;
        const f = sourceIdx - i0;

        if (i0 >= 0 && i1 < tgtData.values.length) {
            const v0 = tgtData.values[i0];
            const v1 = tgtData.values[i1];

            const v0Null = isNull(v0, tgtData.nullValue);
            const v1Null = isNull(v1, tgtData.nullValue);

            if (!v0Null && !v1Null) {
                warped[i] = v0 + f * (v1 - v0);
            } else if (!v0Null) {
                warped[i] = v0;
            } else if (!v1Null) {
                warped[i] = v1;
            }
        }
    }

    return warped;
}


/** Median positive step of an ascending depth grid; null when no usable step exists. */
function medianDepthStep(depths) {
    const steps = [];
    for (let i = 1; i < depths.length; i++) {
        const step = depths[i] - depths[i - 1];
        if (Number.isFinite(step) && step > 0) steps.push(step);
    }
    if (steps.length === 0) return null;
    steps.sort((a, b) => a - b);
    const mid = steps.length >> 1;
    return steps.length % 2 === 0 ? (steps[mid - 1] + steps[mid]) / 2 : steps[mid];
}

export function runAutoDTW(refSeries, tgtSeries, options) {
    const refDepths = Array.isArray(refSeries.depth) ? refSeries.depth : [];
    const tgtDepths = Array.isArray(tgtSeries.depth) ? tgtSeries.depth : [];
    const refValues = Array.isArray(refSeries.value) ? refSeries.value : [];
    const tgtValues = Array.isArray(tgtSeries.value) ? tgtSeries.value : [];
    if (refDepths.length === 0 || tgtDepths.length === 0) return [];
    const opts = Object.assign({ refProminence:0.1, refSpacing:10, tgtProminence:0.1, tgtSpacing:10, windowSize:50, maxShift:250, maxStretch:2, minShift:1 }, options || {});
    const refStep = medianDepthStep(refDepths) || 1;
    const tgtStep = medianDepthStep(tgtDepths) || 1;
    const refData = { depths: refDepths, values: refValues, depthStep: refStep, nullValue: -999.25 };
    const tgtData = { depths: tgtDepths, values: tgtValues, depthStep: tgtStep, nullValue: -999.25 };
    // Spacing settings are depth units (the values the user sees next to the
    // curve unit); feature detection's `distance` is a sample count, so we
    // convert with each curve's own sampling step instead of assuming 1.
    const refSpacingSamples = Math.max(1, Math.round(opts.refSpacing / refStep));
    const tgtSpacingSamples = Math.max(1, Math.round(opts.tgtSpacing / tgtStep));
    const refNorm = normalizeSignal(refValues);
    const tgtNorm = normalizeSignal(tgtValues);
    const refFeatures = detectFeatures(refNorm, refValues, opts.refProminence, refSpacingSamples);
    const tgtFeatures = detectFeatures(tgtNorm, tgtValues, opts.tgtProminence, tgtSpacingSamples);
    refFeatures.forEach(f => f.depth = refData.depths[Math.round(f.idx)]);
    tgtFeatures.forEach(f => f.depth = tgtData.depths[Math.round(f.idx)]);
    if (refFeatures.length === 0 || tgtFeatures.length === 0) return [];
    let rawMatches = matchFeaturesDTW(refFeatures, tgtFeatures, refNorm, tgtNorm, opts.maxShift, opts.windowSize);
    let matches = filterMatches(rawMatches, refData, tgtData, opts.maxStretch, opts.refSpacing, opts.tgtSpacing, opts.minShift);
    if (!matches || matches.length === 0) return [];
    const out = [];
    const seen = new Set();
    for (const m of matches) {
        const refDepth = refData.depths[m.refIdx];
        const tgtDepth = tgtData.depths[m.tgtIdx];
        if (!Number.isFinite(refDepth) || !Number.isFinite(tgtDepth)) continue;
        const key = `${Math.round(refDepth)}:${Math.round(tgtDepth)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ refDepth, tgtDepth });
    }
    return out;
}
