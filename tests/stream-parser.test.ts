import { describe, expect, it } from 'vitest';

import {
	parseNonStreamingBody,
	ResponseStreamParser,
} from '../src/stream-parser';

const encoder = new TextEncoder();

describe('n8n response parser', () => {
	it('parses frames split across arbitrary UTF-8 boundaries', () => {
		const parser = new ResponseStreamParser();
		const bytes = encoder.encode(
			'{"type":"begin","metadata":{"nodeId":"agent","runIndex":0}}\n' +
				'{"type":"item","content":"Hi 👋","metadata":{"nodeId":"agent","runIndex":0}}\n' +
				'{"type":"end","metadata":{"nodeId":"agent","runIndex":0}}\n',
		);
		const events = [
			...parser.push(bytes.slice(0, 17)),
			...parser.push(bytes.slice(17, 91)),
			...parser.push(bytes.slice(91, 93)),
			...parser.push(bytes.slice(93)),
			...parser.finish(),
		];
		expect(events.filter((event) => event.kind === 'frame').map((event) => event.frame.type)).toEqual([
			'begin',
			'item',
			'end',
		]);
		const item = events.find(
			(event) => event.kind === 'frame' && event.frame.type === 'item',
		);
		expect(item?.kind === 'frame' ? item.frame.content : '').toBe('Hi 👋');
	});

	it('treats malformed non-JSON lines as plain streamed items', () => {
		const parser = new ResponseStreamParser();
		const events = [...parser.push(encoder.encode('plain chunk\n')), ...parser.finish()];
		expect(events).toEqual([{ kind: 'frame', frame: { type: 'item', content: 'plain chunk' } }]);
	});

	it('collapses an HTML proxy error into one useful frame', () => {
		const parser = new ResponseStreamParser();
		const events = [
			...parser.push(encoder.encode('<!DOCTYPE html>\n<html>\nproxy timeout\n</html>\n')),
			...parser.finish(),
		];
		expect(events).toHaveLength(1);
		expect(events[0]).toMatchObject({ kind: 'frame', frame: { type: 'error' } });
	});

	it('extracts current non-streaming n8n response shapes', () => {
		expect(parseNonStreamingBody('{"output":"done"}')).toBe('done');
		expect(parseNonStreamingBody('{"message":{"type":"text","text":"hello"}}')).toBe('hello');
		expect(parseNonStreamingBody('plain response')).toBe('plain response');
	});
});
