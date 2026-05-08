import factory
import uuid
from datetime import datetime

class UserFactory(factory.Factory):
    class Meta:
        model = dict

    user_id = factory.LazyFunction(lambda: str(uuid.uuid4()))
    username = factory.Faker('user_name')
    machine_name = 'test-machine'
    role = 'admin'

    @classmethod
    def create(cls, conn, **kwargs):
        obj = cls.build(**kwargs)
        cols = list(obj.keys())
        placeholders = ', '.join(['?'] * len(cols))
        conn.execute(f"INSERT INTO users ({', '.join(cols)}) VALUES ({placeholders})", list(obj.values()))
        return obj

class ProjectFactory(factory.Factory):
    class Meta:
        model = dict

    project_id = factory.LazyFunction(lambda: str(uuid.uuid4()))
    project_name = factory.Faker('company')
    coordinate_system = 'EPSG:4326'
    depth_reference = 'KB'
    unit_system = 'm'
    software_version = '0.1.0'
    created_by = factory.SubFactory(UserFactory)

    @classmethod
    def create(cls, conn, **kwargs):
        # Handle subfactory manually for raw SQL
        if 'created_by' not in kwargs or isinstance(kwargs['created_by'], dict):
            user = UserFactory.create(conn, **(kwargs.pop('created_by', {})))
            kwargs['created_by'] = user['user_id']
        
        obj = cls.build(**kwargs)
        cols = list(obj.keys())
        placeholders = ', '.join(['?'] * len(cols))
        conn.execute(f"INSERT INTO projects ({', '.join(cols)}) VALUES ({placeholders})", list(obj.values()))
        return obj

class WellFactory(factory.Factory):
    class Meta:
        model = dict

    well_id = factory.LazyFunction(lambda: str(uuid.uuid4()))
    well_name = factory.Faker('city')
    
    @classmethod
    def create(cls, conn, project_id, user_id, **kwargs):
        kwargs['project_id'] = project_id
        kwargs['loaded_by'] = user_id
        obj = cls.build(**kwargs)
        cols = list(obj.keys())
        placeholders = ', '.join(['?'] * len(cols))
        conn.execute(f"INSERT INTO wells ({', '.join(cols)}) VALUES ({placeholders})", list(obj.values()))
        return obj

class DatasetFactory(factory.Factory):
    class Meta:
        model = dict

    dataset_id = factory.LazyFunction(lambda: str(uuid.uuid4()))
    dataset_name = 'Raw LAS'
    dataset_type = 'raw'
    depth_from = 100.0
    depth_to = 200.0
    depth_type = 'MD'

    @classmethod
    def create(cls, conn, well_id, user_id, **kwargs):
        kwargs['well_id'] = well_id
        kwargs['loaded_by'] = user_id
        obj = cls.build(**kwargs)
        cols = list(obj.keys())
        placeholders = ', '.join(['?'] * len(cols))
        conn.execute(f"INSERT INTO datasets ({', '.join(cols)}) VALUES ({placeholders})", list(obj.values()))
        return obj

class CurveFactory(factory.Factory):
    class Meta:
        model = dict

    curve_id = factory.LazyFunction(lambda: str(uuid.uuid4()))
    curve_name = 'GR'
    curve_type = 'raw'
    unit = 'GAPI'
    depth_from = 100.0
    depth_to = 200.0
    point_count = 100

    @classmethod
    def create(cls, conn, dataset_id, well_id, user_id, **kwargs):
        kwargs['dataset_id'] = dataset_id
        kwargs['well_id'] = well_id
        kwargs['loaded_by'] = user_id
        obj = cls.build(**kwargs)
        cols = list(obj.keys())
        placeholders = ', '.join(['?'] * len(cols))
        conn.execute(f"INSERT INTO curves ({', '.join(cols)}) VALUES ({placeholders})", list(obj.values()))
        return obj
