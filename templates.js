// Ready-to-use Scratch 3.0 project templates (work offline without API key)
// Also serves as reference examples for the Gemini system prompt.

window.SCRATCH_TEMPLATES = [
  {
    id: 'catch-apples',
    title: 'Chytání jablek',
    summary: 'Kočka se pohybuje šipkami vlevo/vpravo a chytá padající jablka za body.',
    prompt: 'Vytvoř hru, kde kočka chodí šipkami doleva a doprava, z horního okraje padají jablka a každé chycené jablko přidá 1 bod do skóre.',
    spec: {
      title: 'Chytání jablek',
      backdrop: 'meadow',
      variables: [{ name: 'skóre', value: 0, visible: true }],
      sprites: [
        {
          name: 'Kočka',
          costume: 'cat',
          x: 0,
          y: -120,
          size: 85,
          rotationStyle: 'left-right',
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'set_var', name: 'skóre', value: 0 },
                { op: 'goto_xy', x: 0, y: -120 },
                { op: 'set_rotation_style', style: 'left-right' },
                {
                  op: 'forever',
                  body: [
                    {
                      op: 'if',
                      condition: { op: 'key_pressed', key: 'right arrow' },
                      body: [
                        { op: 'point_direction', direction: 90 },
                        { op: 'change_x', dx: 8 }
                      ]
                    },
                    {
                      op: 'if',
                      condition: { op: 'key_pressed', key: 'left arrow' },
                      body: [
                        { op: 'point_direction', direction: -90 },
                        { op: 'change_x', dx: -8 }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        },
        {
          name: 'Jablko',
          costume: 'apple',
          x: 0,
          y: 160,
          size: 75,
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'goto_xy', x: { op: 'random', from: -200, to: 200 }, y: 170 },
                {
                  op: 'forever',
                  body: [
                    { op: 'change_y', dy: -5 },
                    {
                      op: 'if',
                      condition: { op: 'touching', target: 'Kočka' },
                      body: [
                        { op: 'change_var', name: 'skóre', by: 1 },
                        { op: 'goto_xy', x: { op: 'random', from: -200, to: 200 }, y: 170 }
                      ]
                    },
                    {
                      op: 'if',
                      condition: { op: 'lt', a: { op: 'y' }, b: -165 },
                      body: [
                        { op: 'goto_xy', x: { op: 'random', from: -200, to: 200 }, y: 170 }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  },
  {
    id: 'jumping-cat',
    title: 'Skákající kočka (vlastní blok)',
    summary: 'Přeskakuj mezerníkem překážky pomocí vlastního bloku skoč (síla) a sbírej body.',
    prompt: 'Udělej hru, kde kočka má vlastní blok skoč s parametrem síla, skáče mezerníkem přes jedoucí překážku a sbírá body.',
    spec: {
      title: 'Skákající kočka',
      backdrop: 'meadow',
      variables: [{ name: 'body', value: 0, visible: true }],
      sprites: [
        {
          name: 'Kočka',
          costume: 'cat',
          x: -140,
          y: -100,
          size: 80,
          scripts: [
            {
              event: 'define',
              name: 'skoč',
              params: [{ name: 'síla', type: 'string' }],
              warp: false,
              blocks: [
                { op: 'repeat', times: 10, body: [{ op: 'change_y', dy: { op: 'arg', name: 'síla' } }] },
                { op: 'repeat', times: 10, body: [{ op: 'change_y', dy: { op: 'mul', a: { op: 'arg', name: 'síla' }, b: -1 } }] }
              ]
            },
            {
              event: 'flag',
              blocks: [
                { op: 'set_var', name: 'body', value: 0 },
                { op: 'goto_xy', x: -140, y: -100 }
              ]
            },
            {
              event: 'key',
              key: 'space',
              blocks: [
                { op: 'call', name: 'skoč', args: [12] }
              ]
            }
          ]
        },
        {
          name: 'Překážka',
          costume: 'obstacle',
          x: 220,
          y: -105,
          size: 85,
          scripts: [
            {
              event: 'flag',
              blocks: [
                {
                  op: 'forever',
                  body: [
                    { op: 'goto_xy', x: 230, y: -105 },
                    { op: 'glide_xy', secs: 1.5, x: -230, y: -105 },
                    { op: 'change_var', name: 'body', by: 1 }
                  ]
                }
              ]
            },
            {
              event: 'flag',
              blocks: [
                {
                  op: 'forever',
                  body: [
                    {
                      op: 'if',
                      condition: { op: 'touching', target: 'Kočka' },
                      body: [
                        { op: 'say_for', message: 'Konec hry!', secs: 1.5 },
                        { op: 'stop', option: 'all' }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        }
      ]
    }
  },
  {
    id: 'rainbow-spiral',
    title: 'Barevná spirála perem',
    summary: 'Tužka vykreslí pomocí rozšíření Pero plynulou geometrickou duhovou spirálu.',
    prompt: 'Naprogramuj tužku, která vymaže plátno, položí pero a nakreslí barevnou spirálu s proměnnou délkou kroku.',
    spec: {
      title: 'Barevná spirála',
      backdrop: 'chalkboard',
      variables: [{ name: 'krok', value: 5, visible: false }],
      sprites: [
        {
          name: 'Tužka',
          costume: 'pencil',
          x: 0,
          y: 0,
          size: 70,
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'pen_clear' },
                { op: 'goto_xy', x: 0, y: 0 },
                { op: 'point_direction', direction: 90 },
                { op: 'pen_size', size: 3 },
                { op: 'pen_color', color: '#2563EB' },
                { op: 'pen_down' },
                { op: 'set_var', name: 'krok', value: 5 },
                {
                  op: 'repeat',
                  times: 70,
                  body: [
                    { op: 'move', steps: { op: 'var', name: 'krok' } },
                    { op: 'turn_right', degrees: 62 },
                    { op: 'pen_change_color', by: 6 },
                    { op: 'change_var', name: 'krok', by: 2 }
                  ]
                },
                { op: 'pen_up' }
              ]
            }
          ]
        }
      ]
    }
  },
  {
    id: 'space-chase',
    title: 'Honička 3 postav (zprávy)',
    summary: 'Kočka sbírá mince, Duch ji pronásleduje a při 5 bodech si postavy pošlou zprávu o výhře.',
    prompt: 'Vytvoř hru pro 3 postavy: Kočka se ovládá šipkami a sbírá Mince za body, Duch neustále míří na Kočku a pronásleduje ji. Když Kočka nasbírá 5 mincí, vyšle zprávu vyhra a všechny postavy na ni zareagují.',
    spec: {
      title: 'Honička 3 postav',
      backdrop: 'meadow',
      variables: [{ name: 'skóre', value: 0, visible: true }],
      sprites: [
        {
          name: 'Kočka',
          costume: 'cat',
          x: -120,
          y: 0,
          size: 75,
          rotationStyle: 'left-right',
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'set_var', name: 'skóre', value: 0 },
                { op: 'goto_xy', x: -120, y: 0 },
                { op: 'set_rotation_style', style: 'left-right' },
                {
                  op: 'forever',
                  body: [
                    { op: 'if', condition: { op: 'key_pressed', key: 'right arrow' }, body: [{ op: 'point_direction', direction: 90 }, { op: 'change_x', dx: 6 }] },
                    { op: 'if', condition: { op: 'key_pressed', key: 'left arrow' }, body: [{ op: 'point_direction', direction: -90 }, { op: 'change_x', dx: -6 }] },
                    { op: 'if', condition: { op: 'key_pressed', key: 'up arrow' }, body: [{ op: 'change_y', dy: 6 }] },
                    { op: 'if', condition: { op: 'key_pressed', key: 'down arrow' }, body: [{ op: 'change_y', dy: -6 }] }
                  ]
                }
              ]
            },
            {
              event: 'broadcast',
              message: 'vyhra',
              blocks: [
                { op: 'say_for', message: 'Vyhrál jsem všech 5 mincí!', secs: 2 },
                { op: 'stop', option: 'all' }
              ]
            }
          ]
        },
        {
          name: 'Mince',
          costume: 'coin',
          x: 110,
          y: 60,
          size: 70,
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'goto_xy', x: { op: 'random', from: -180, to: 180 }, y: { op: 'random', from: -130, to: 130 } },
                {
                  op: 'forever',
                  body: [
                    {
                      op: 'if',
                      condition: { op: 'touching', target: 'Kočka' },
                      body: [
                        { op: 'change_var', name: 'skóre', by: 1 },
                        { op: 'goto_xy', x: { op: 'random', from: -180, to: 180 }, y: { op: 'random', from: -130, to: 130 } },
                        {
                          op: 'if',
                          condition: { op: 'eq', a: { op: 'var', name: 'skóre' }, b: 5 },
                          body: [{ op: 'broadcast', message: 'vyhra' }]
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          ]
        },
        {
          name: 'Duch',
          costume: 'ghost',
          x: 160,
          y: -90,
          size: 75,
          scripts: [
            {
              event: 'flag',
              blocks: [
                { op: 'goto_xy', x: 160, y: -90 },
                {
                  op: 'forever',
                  body: [
                    { op: 'point_towards', target: 'Kočka' },
                    { op: 'move', steps: 2.5 },
                    {
                      op: 'if',
                      condition: { op: 'touching', target: 'Kočka' },
                      body: [
                        { op: 'say_for', message: 'Chytil jsem tě!', secs: 1.5 },
                        { op: 'stop', option: 'all' }
                      ]
                    }
                  ]
                }
              ]
            },
            {
              event: 'broadcast',
              message: 'vyhra',
              blocks: [
                { op: 'say_for', message: 'Tentokrát jsi utekl!', secs: 2 }
              ]
            }
          ]
        }
      ]
    }
  },
];
