import { ChevronRight } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import type { CreatorPageProps } from '@/app/features/staff/CreatorStories';
import type { CreatorContentStatisticsDto } from '@/app/types/backendContracts';
import { creatorTodos } from './creatorStatsMetrics';

export function CreatorTodoList({ content, go, onOpenTab }: {
  content: CreatorContentStatisticsDto;
  go: CreatorPageProps['go'];
  onOpenTab: (tab: 'content') => void;
}) {
  const todos = creatorTodos(content);

  return (
    <section className="st-card crs-todos">
      <h3 className="sec-h">Việc nên làm</h3>
      {todos.length === 0 ? (
        <div className="crs-todos-empty">
          <Frog mood="happy" size={48} />
          <span>Không có việc cần làm</span>
        </div>
      ) : (
        <ul>
          {todos.map(({ text, action }) => (
            <li key={text}>
              {action ? (
                <button
                  type="button"
                  className="btn btn-g crs-todo"
                  onClick={() => action === 'content' ? onOpenTab('content') : go(action)}
                >
                  <span>{text}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              ) : <span className="crs-todo">{text}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
