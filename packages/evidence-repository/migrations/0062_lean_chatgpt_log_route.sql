SET search_path TO __SCHEMA__, public;

-- The optional dev connector has the same research contract but its own recorded route.
ALTER TABLE research_call_record
  DROP CONSTRAINT research_call_record_route_check,
  ADD CONSTRAINT research_call_record_route_check CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini', '/mcp/lean'));

ALTER TABLE research_error_log
  DROP CONSTRAINT research_error_log_route_check,
  ADD CONSTRAINT research_error_log_route_check CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini', '/mcp/lean'));

ALTER TABLE research_full_call_log
  DROP CONSTRAINT research_full_call_log_route_check,
  ADD CONSTRAINT research_full_call_log_route_check CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini', '/mcp/lean'));

ALTER TABLE research_record_steps
  DROP CONSTRAINT research_record_steps_route_check,
  ADD CONSTRAINT research_record_steps_route_check CHECK (route IN ('/mcp', '/mcp/claude', '/mcp/gemini', '/mcp/lean'));
