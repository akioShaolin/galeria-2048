export const HUB_NODE_WIDTH = 230;
export const HUB_NODE_HEIGHT = 124;
export const HUB_INFLUENCE_OFFSET = 25;

export type Point = { x: number; y: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
type Segment = { start: Point; end: Point; dx: number; dy: number; length: number; box: Bounds };
export type Route = {
	source: string; target: string; kind: "parentesco" | "influencia";
	segments: Segment[]; box: Bounds;
};

const EPS = 0.01;
const halfWidth = HUB_NODE_WIDTH / 2;
const halfHeight = HUB_NODE_HEIGHT / 2;

export function makeRoute(source: string, target: string, kind: Route["kind"], points: Point[]): Route {
	const segments = points.slice(1).flatMap((end, index) => {
		const start = points[index];
		const dx = end.x - start.x;
		const dy = end.y - start.y;
		const length = Math.hypot(dx, dy);
		if (length < EPS) return [];
		return [{ start, end, dx, dy, length, box: {
			minX: Math.min(start.x, end.x), maxX: Math.max(start.x, end.x),
			minY: Math.min(start.y, end.y), maxY: Math.max(start.y, end.y),
		} }];
	});
	return { source, target, kind, segments, box: {
		minX: Math.min(...points.map(({ x }) => x)), maxX: Math.max(...points.map(({ x }) => x)),
		minY: Math.min(...points.map(({ y }) => y)), maxY: Math.max(...points.map(({ y }) => y)),
	} };
}

// Intersect a ray with the same rounded rectangle as the renderer. It uses the
// outside of the normal 1px border; selected-node borders and arrows are cosmetic.
function nodeBoundary(center: Point, toward: Point): Point {
	const dx = toward.x - center.x;
	const dy = toward.y - center.y;
	const rx = halfWidth + 0.5;
	const ry = halfHeight + 0.5;
	const limit = Math.min(rx / Math.abs(dx), ry / Math.abs(dy));
	if (!Number.isFinite(limit)) return center;
	const radius = 8;
	if (Math.abs(dx * limit) <= rx - radius || Math.abs(dy * limit) <= ry - radius) {
		return { x: center.x + limit * dx, y: center.y + limit * dy };
	}
	const cx = rx - radius;
	const cy = ry - radius;
	const a = dx * dx + dy * dy;
	const b = Math.abs(dx) * cx + Math.abs(dy) * cy;
	const t = (b + Math.sqrt(Math.max(0, b * b - a * (cx * cx + cy * cy - radius * radius)))) / a;
	return { x: center.x + t * dx, y: center.y + t * dy };
}

/** Sample the existing single-control-point Cytoscape quadratic, not the center-to-center chord. */
export function influencePoints(source: Point, target: Point): Point[] {
	const left = nodeBoundary(source, target);
	const right = nodeBoundary(target, source);
	const dx = target.x - source.x;
	const dy = target.y - source.y;
	const length = Math.hypot(dx, dy);
	if (length < EPS) return [left, right];
	const control = {
		x: (left.x + right.x) / 2 - dy / length * HUB_INFLUENCE_OFFSET,
		y: (left.y + right.y) / 2 + dx / length * HUB_INFLUENCE_OFFSET,
	};
	const start = nodeBoundary(source, control);
	const end = nodeBoundary(target, control);
	// A quadratic's chord deviation shrinks by 4 per subdivision.
	const steps = 16;
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		const u = 1 - t;
		return {
			x: u * u * start.x + 2 * u * t * control.x + t * t * end.x,
			y: u * u * start.y + 2 * u * t * control.y + t * t * end.y,
		};
	});
}

const overlaps = (a: Bounds, b: Bounds) =>
	a.minX <= b.maxX + EPS && a.maxX >= b.minX - EPS && a.minY <= b.maxY + EPS && a.maxY >= b.minY - EPS;
const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

// Return the two outgoing directions at an intersection, even at internal bends.
// Route endpoints (including a common node port) have only one direction.
function spokes(route: Route, index: number, t: number): Point[] {
	const segment = route.segments[index];
	const atStart = t * segment.length < EPS;
	const atEnd = (1 - t) * segment.length < EPS;
	const before = atStart ? route.segments[index - 1] : segment;
	const after = atEnd ? route.segments[index + 1] : segment;
	return before && after ? [{ x: -before.dx, y: -before.dy }, { x: after.dx, y: after.dy }] : [];
}

/** Count crossing pairs, not every intersection of the same two routes. */
export function routesCross(a: Route, b: Route): boolean {
	if (!overlaps(a.box, b.box)) return false;
	for (const [i, first] of a.segments.entries()) {
		for (const [j, second] of b.segments.entries()) {
			if (!overlaps(first.box, second.box)) continue;
			const determinant = cross(first.dx, first.dy, second.dx, second.dy);
			// Parallel/collinear segments, including shared corridors, are not crossings.
			if (Math.abs(determinant) <= 1e-8 * first.length * second.length) continue;
			const x = second.start.x - first.start.x;
			const y = second.start.y - first.start.y;
			const t = cross(x, y, second.dx, second.dy) / determinant;
			const u = cross(x, y, first.dx, first.dy) / determinant;
			if (t < -EPS / first.length || t > 1 + EPS / first.length ||
				u < -EPS / second.length || u > 1 + EPS / second.length) continue;
			const aSpokes = spokes(a, i, t);
			const bSpokes = spokes(b, j, u);
			if (aSpokes.length !== 2 || bSpokes.length !== 2) continue;
			// Around a true crossing the two routes alternate; a touch or a shared
			// direction where a corridor branches does not alternate strictly.
			const rays = [...aSpokes, ...bSpokes].map(({ x, y }, index) => ({
				angle: Math.atan2(y, x), first: index < 2,
			})).sort((p, q) => p.angle - q.angle);
			if (rays.every((ray, index) => {
				const next = rays[(index + 1) % rays.length];
				const angleGap = next.angle - ray.angle + (index === rays.length - 1 ? 2 * Math.PI : 0);
				return ray.first !== next.first && angleGap > 1e-7;
			})) return true;
		}
	}
	return false;
}

/** Test the open interior of a node box via clipping in each dimension. */
export function crossesNode(route: Route, node: Point): boolean {
	const box = {
		minX: node.x - halfWidth + EPS, maxX: node.x + halfWidth - EPS,
		minY: node.y - halfHeight + EPS, maxY: node.y + halfHeight - EPS,
	};
	if (!overlaps(box, route.box)) return false;
	return route.segments.some(({ start, dx, dy, box: segmentBox }) => {
		if (!overlaps(segmentBox, box)) return false;
		let enter = 0;
		let exit = 1;
		for (const [origin, delta, min, max] of [
			[start.x, dx, box.minX, box.maxX], [start.y, dy, box.minY, box.maxY],
		]) {
			if (Math.abs(delta) < EPS) {
				if (origin <= min || origin >= max) return false;
				continue;
			}
			const lo = (min - origin) / delta;
			const hi = (max - origin) / delta;
			enter = Math.max(enter, Math.min(lo, hi));
			exit = Math.min(exit, Math.max(lo, hi));
		}
		return exit > enter;
	});
}
