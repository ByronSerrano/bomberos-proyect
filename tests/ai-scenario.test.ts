import { describe, expect, test } from 'bun:test';
import { facilitateCommandTurn, generateScenario } from '@server/ai-scenario';
import { createHandler } from '@server/app';

const token = 'Bearer fake_test_key_never_sent';
const input = {
  model: 'gpt-6.1-terra',
  language: 'en',
  type: 'Sismo',
  site: 'Fictional venue',
  brief: 'Practice coordinating a tabletop drill.',
  rounds: 2,
};
const draft = {
  title: 'Fictional training drill',
  context: 'A fictional venue is conducting a drill.',
  objective: 'Practice communication.',
  resources: 'Two simulated teams.',
  roles: 'Exercise facilitator.',
  constraints: 'The map represents the fictional venue.',
  events: [
    { title: 'Briefing', detail: 'Document the available information.' },
    { title: 'Change', detail: 'The facilitator reports a change to the exercise.' },
  ],
};
function providerResult(value: unknown) {
  return Response.json({
    status: 'completed',
    output: [{ content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
    usage: { input_tokens: 130, output_tokens: 100 },
  });
}

describe('bring-your-own-key exercise generation', () => {
  test('command facilitation allows only supplied options and never preselects a briefing', async () => {
    const turn = {
      mode: 'response',
      model: 'gpt-6.1-terra',
      language: 'en',
      stage: 'Interpretation',
      question: 'How would you report the observations?',
      dilemma: 'A fictional report arrives.',
      observed: {
        at: '2023-07-12T09:58:00.000Z',
        newDetections: 23,
        cumulative: 23,
        teams: 3,
        logistics: 2,
        analysts: 2,
      },
      choices: [{ id: 'report', title: 'Report observed points', resources: 'One analyst' }],
      answer: 'I would report the observed points.',
    };
    const signal = new AbortController().signal;
    for (const [mode, returned, expected] of [
      ['response', 'report', 'report'],
      ['response', 'unavailable', null],
      ['brief', 'report', null],
    ] as const) {
      const output = await facilitateCommandTurn({ ...turn, mode }, token, signal, async () =>
        providerResult({ message: 'Training discussion.', choiceId: returned }),
      );
      expect(output.choiceId).toBe(expected);
    }
  });
  test('only the caller key is forwarded to OpenAI and never appears in the result', async () => {
    const result = await generateScenario(
      input,
      token,
      new AbortController().signal,
      async (url, options) => {
        expect(url).toBe('https://api.openai.com/v1/responses');
        expect(new Headers(options.headers).get('Authorization')).toBe(token);
        expect(options.redirect).toBe('error');
        const body = JSON.parse(String(options.body));
        expect(body.store).toBe(false);
        expect(body.max_output_tokens).toBe(2600);
        expect(String(options.body)).not.toContain(token);
        return providerResult(draft);
      },
    );
    expect(result).toEqual({ draft, usage: { input_tokens: 130, output_tokens: 100 } });
    expect(JSON.stringify(result)).not.toContain(token);
  });

  test('requires a key, rejects invalid drafts and sanitizes upstream errors', async () => {
    const signal = new AbortController().signal;
    await expect(
      generateScenario(input, null, signal, async () => {
        throw new Error('Request should not be sent');
      }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      generateScenario(input, token, signal, async () =>
        providerResult({ ...draft, events: [...draft.events, draft.events[0]] }),
      ),
    ).rejects.toMatchObject({
      status: 502,
      message: 'La IA no devolvió un borrador completo y válido.',
    });
    await expect(
      generateScenario(input, token, signal, async () => new Response(token, { status: 401 })),
    ).rejects.toMatchObject({
      status: 401,
      message: 'OpenAI rechazó la clave o los permisos del proyecto.',
    });
  });

  test('the local route blocks cross-origin access before invoking generation', async () => {
    let attempts = 0;
    const handler = createHandler({
      webPort: 5173,
      mapKey: undefined,
      scenario: async () => {
        attempts++;
        return { draft, usage: null };
      },
    });
    const request = (origin: string) =>
      new Request('http://127.0.0.1:8787/api/ai/scenario', {
        method: 'POST',
        headers: { Origin: origin, Authorization: token, 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
    expect((await handler(request('https://example.org'))).status).toBe(403);
    expect(attempts).toBe(0);
    const reply = await handler(request('http://127.0.0.1:5173'));
    expect(reply.status).toBe(200);
    expect(reply.headers.get('Cache-Control')).toBe('no-store');
    expect(await reply.text()).not.toContain(token);
    expect(attempts).toBe(1);
  });
});
