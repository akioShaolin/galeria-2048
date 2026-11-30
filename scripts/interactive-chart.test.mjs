import test from "node:test";
import assert from "node:assert/strict";
import { parseCSV, parseJSON, timestamp, numeric, normalizePoints, lineBuckets, lowerBound, nearest, unitFactor, viewport, validDomain } from "../src/lib/interactive-chart/data.ts";
import { resample, movingAverage, demo } from "../src/lib/interactive-chart/smoothing.ts";

test("CSV handles BOM, locale delimiters, escaped quotes and embedded newlines", () => {
	const rows = parseCSV('\uFEFFt;v;n\r\n"a; b";1,25;"linha 1\nlinha 2 ""ok"""\r\n');
	assert.deepEqual(rows, [{ t: "a; b", v: "1,25", n: 'linha 1\nlinha 2 "ok"' }]);
	assert.equal(numeric(rows[0].v, ","), 1.25);
	assert.throws(() => parseCSV('x,y\n1,"broken'));
	assert.throws(() => parseCSV("x,x\n1,2"));
	assert.throws(() => parseCSV("x,y\n1"));
	assert.throws(() => parseCSV("x;y,z\n1;2,3"));
});

test("JSON collection is explicit and keeps raw precision and nulls", () => {
	const records = parseJSON('{"result":{"records":[{"t":12.0123456789,"p":null}]}}', "result.records");
	assert.equal(records[0].t, 12.0123456789);
	assert.equal(records[0].p, null);
	assert.throws(() => parseJSON('{"x":[]}', "x"));
	assert.throws(() => parseJSON('{"x":[]}', "constructor"));
	assert.throws(() => parseJSON('[true,2]'));
});

test("ISO and Brazilian timestamps honor offsets, fractional seconds and part validity", () => {
	assert.equal(timestamp("29/02/2000 09:30:00,125", "br", "-03:00"), timestamp("2000-02-29T12:30:00.125Z"));
	assert.equal(timestamp("2000-02-29T09:30:00.000001-03:00"), timestamp("2000-02-29T12:30:00.000001Z"));
	for (const date of ["29/02/2001", "2000-01-01T00:00+02:80", "2000-01-01T25:00", "2000-01-01T00:01:00.1234567Z"]) assert.throws(() => timestamp(date));
});

test("independent axes use actual coordinates and preserve invalid/empty distinctions", () => {
	const spec = { id: "a", axis: "power", unit: "kW", color: "white", label: "A", source: "dir", y: "y" };
	const rows = [{ x: 15, y: -7 }, { x: 1, y: "0" }, { x: 9, y: null }];
	const series = normalizePoints(spec, { records: rows, x: { kind: "number", column: "x" } }, rows);
	assert.deepEqual(series.map(({ x, y }) => [x, y]), [[1, 0], [9, null], [15, -7]]);
	assert.equal(lowerBound(series, 8), 1);
	assert.equal(nearest([{ x: 1 }, { x: 15 }], 8), 0);
	assert.throws(() => numeric(Infinity));
	assert.throws(() => numeric("70.123", ","));
	assert.throws(() => numeric("0x20"));
	assert.throws(() => numeric(false));
});

test("ranges need an ordered min, mean and max; neither OHLC nor extra points", () => {
	const spec = { id: "a", axis: "power", unit: "W", color: "white", label: "A", type: "band" };
	assert.equal(normalizePoints({ ...spec, points: [{ x: 1, y: 9, lower: 3, upper: 10 }] })[0].lower, 3);
	assert.throws(() => normalizePoints({ ...spec, points: [{ x: 1, y: 10, lower: 3, upper: 9 }] }));
	assert.equal(unitFactor("W", "kW"), 0.001);
	assert.equal(unitFactor("MW", "W"), 1e6);
	assert.throws(() => unitFactor("V", "kW"));
});

test("visible line buckets keep max, min and gaps while leaving original points alone", () => {
	const points = [2, 9, -5, 1, null, 7, 7].map((y, x) => ({ x, y }));
	points.push({ x: 25, y: 50 });
	const groups = lineBuckets(points, [0, 30], 10, () => 0, 6);
	assert.deepEqual(groups.map(s => s.map(p => p.y)), [[2, 9, -5, 1], [7, 7], [50]]);
	assert.equal(points.length, 8);
});

test("zoom window is confined to its requested axis with linear or log mapping", () => {
	assert.deepEqual(viewport([0, 100], .4, .5), [30, 70]);
	const [a, b] = viewport([1, 100], .5, 1, "log");
	assert.ok(Math.abs(a - 10) < 1e-9 && Math.abs(b - 100) < 1e-9);
	assert.equal(validDomain([-1, 100], "log"), false);
	assert.equal(validDomain([5, 5]), false);
});

test("prototype demo matches Python synthetic fixture and finer grid can add points", () => {
	const raw = [{ x: 0, y: 100 }, { x: 10, y: 160 }, { x: 15, y: 110 }];
	const linear = resample(raw, 5, true), closest = resample(raw, 5, false);
	assert.deepEqual(linear.map(p => p.y), [100, 130, 160, 110]);
	assert.deepEqual(closest.map(p => p.y), [100, 100, 160, 110]);
	assert.equal(closest[1].sourceX, 0);
	assert.deepEqual(movingAverage(linear, 3).map(p => p.y), [115, 130, 400 / 3, 135]);
	assert.throws(() => movingAverage(linear, 2));
	assert.throws(() => resample([{ x: 0, y: 1 }, { x: 0, y: 2 }], 5, true));
	const detailed = demo(1, 5, true);
	assert.ok(detailed.sampled.length > detailed.inputCount);
});
