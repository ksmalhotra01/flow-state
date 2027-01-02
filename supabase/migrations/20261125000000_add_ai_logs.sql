CREATE TABLE ai_logs (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid REFERENCES auth.users,
  session_id         uuid REFERENCES sessions(id) ON DELETE SET NULL,
  action             text NOT NULL,
  model_id           text NOT NULL,
  input_tokens       int,
  output_tokens      int,
  cache_read_tokens  int,
  cache_write_tokens int,
  cost_usd           numeric(10,8),
  latency_ms         int,
  status             text NOT NULL DEFAULT 'success',
  error              text,
  created_at         timestamptz DEFAULT now()
);
ALTER TABLE ai_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ai_logs_select" ON ai_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "ai_logs_insert" ON ai_logs FOR INSERT WITH CHECK (auth.uid() = user_id);
