const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');

const HTTP_STATUS_CODES = {
  200: { title: 'OK', description: 'The request succeeded.' },
  201: { title: 'Created', description: 'The request succeeded and a new resource was created.' },
  204: { title: 'No Content', description: 'The request succeeded, with no response body returned.' },
  301: { title: 'Moved Permanently', description: 'The resource URL has permanently changed to the Location header.' },
  302: { title: 'Found', description: 'The resource is temporarily located at a different URI.' },
  304: { title: 'Not Modified', description: 'Cached resource has not changed since the last request.' },
  307: { title: 'Temporary Redirect', description: 'Temporary redirect preserving the original HTTP method.' },
  308: { title: 'Permanent Redirect', description: 'Permanent redirect preserving the original HTTP method.' },
  400: { title: 'Bad Request', description: 'The server could not understand the request due to invalid syntax or parameters.' },
  401: { title: 'Unauthorized', description: 'Authentication is required and has failed or not been provided.' },
  403: { title: 'Forbidden', description: 'The client is authenticated but lacks permission to access the resource.' },
  404: { title: 'Not Found', description: 'The requested resource could not be found on the server.' },
  405: { title: 'Method Not Allowed', description: 'The HTTP method is not supported for the target resource.' },
  408: { title: 'Request Timeout', description: 'The server timed out waiting for the client request.' },
  409: { title: 'Conflict', description: 'The request conflicts with the current state of the target resource.' },
  413: { title: 'Payload Too Large', description: 'The request entity exceeds limits defined by the server.' },
  415: { title: 'Unsupported Media Type', description: 'The media format of the request data is not supported.' },
  418: { title: "I'm a teapot", description: 'The server refuses the attempt to brew coffee with a teapot (RFC 2324).' },
  422: { title: 'Unprocessable Content', description: 'The request was well-formed but failed semantic validation.' },
  429: { title: 'Too Many Requests', description: 'Rate limit exceeded; retry after the Retry-After window.' },
  500: { title: 'Internal Server Error', description: 'The server encountered an unexpected condition that prevented fulfilling the request.' },
  502: { title: 'Bad Gateway', description: 'An upstream server returned an invalid response to the gateway/proxy.' },
  503: { title: 'Service Unavailable', description: 'The server is temporarily overloaded or down for maintenance.' },
  504: { title: 'Gateway Timeout', description: 'An upstream server did not respond in time to the gateway/proxy.' },
};

function getCategoryMeta(code) {
  if (code >= 200 && code < 300) return { label: '2xx Success', color: 0x57f287 };
  if (code >= 300 && code < 400) return { label: '3xx Redirection', color: 0x5865f2 };
  if (code >= 400 && code < 500) return { label: '4xx Client Error', color: 0xfee75c };
  if (code >= 500 && code < 600) return { label: '5xx Server Error', color: 0xed4245 };
  return { label: '1xx Informational', color: 0x99aab5 };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('http')
    .setDescription('Looks up the meaning of an HTTP status code')
    .addIntegerOption(option =>
      option
        .setName('code')
        .setDescription('HTTP status code (e.g. 200, 401, 404, 429, 502)')
        .setMinValue(100)
        .setMaxValue(599)
        .setRequired(true),
    ),
  async execute(interaction) {
    const code = interaction.options.getInteger('code', true);
    const entry = HTTP_STATUS_CODES[code];

    if (!entry) {
      await interaction.reply({
        content: `❌ HTTP status code \`${code}\` is not in the quick-reference list. Try common codes like \`200\`, \`201\`, \`400\`, \`401\`, \`403\`, \`404\`, \`422\`, \`429\`, \`500\`, \`502\`, or \`503\`.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const { label, color } = getCategoryMeta(code);

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(`🌐 HTTP ${code} — ${entry.title}`)
      .setDescription(entry.description)
      .addFields(
        {
          name: 'Status Code',
          value: `\`${code}\``,
          inline: true,
        },
        {
          name: 'Category',
          value: `\`${label}\``,
          inline: true,
        },
      )
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
};